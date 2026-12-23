// Shallow hierarchical heads over local MiniLM embeddings for the learned-tier prototype.
// Pure math: rubric layout, three-state conditional targets, deterministic mini-batch Adam,
// soft parent gating, per-leaf threshold scoring and part-level metrics. No production wiring.
import {
  ALL_LEAVES, DETAIL_KEYS, LABEL_KEYS, TOP_WEIGHTS, RUBRIC_VERSION,
} from "../rule-tier/rubric.mjs";

export const TOP_KEYS = ["context", "changeReq", "successCriterions"];
export { DETAIL_KEYS, LABEL_KEYS, ALL_LEAVES, TOP_WEIGHTS };
export const PROOF_KEY = "successCriterions";
export const FEATURE_MODES = ["embedding", "embedding+rule"];

const TOP_FOR_BUCKET = {
  systemContext: "context",
  taskContext: "context",
  functional: "changeReq",
  nonFunctional: null,
  target: "changeReq",
  consequents: "changeReq",
  successCriterions: "successCriterions",
};

export const LEAF_SPECS = ALL_LEAVES.map((leaf) => ({
  key: `${leaf.detail}::${leaf.label}`,
  detail: leaf.detail,
  label: leaf.label,
  conditional: !!leaf.conditional,
  parentTop: TOP_FOR_BUCKET[leaf.detail],
}));
export const LEAF_SPEC_BY_KEY = new Map(LEAF_SPECS.map((s) => [s.key, s]));
export const LEAF_SPEC_BY_LABEL = new Map(LEAF_SPECS.map((s) => [s.label, s]));
export const RULE_FEATURE_DIM = LEAF_SPECS.length;

export const HEAD_LAYOUT = {
  topKeys: TOP_KEYS,
  detailKeys: DETAIL_KEYS,
  leaves: LEAF_SPECS,
  headKeys: [
    ...TOP_KEYS.map((k) => `top::${k}`),
    ...DETAIL_KEYS.map((k) => `detail::${k}`),
    ...LEAF_SPECS.map((s) => `leaf::${s.key}`),
  ],
};
HEAD_LAYOUT.headIndex = new Map(HEAD_LAYOUT.headKeys.map((k, i) => [k, i]));
export const HEAD_COUNT = HEAD_LAYOUT.headKeys.length;

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export function sigmoid(x) {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

export const DEFAULT_HEAD_POLICY = {
  alphaDetail: 0.3,
  alphaTop: 0.25,
  leafThreshold: 0.5,
  leafThresholds: {},
  detailThreshold: 0.45,
  topThreshold: 0.45,
  fallbackThreshold: 0.6,
};

/** Turn embeddings and mode into feature rows. Hybrid appends 40 binary rule-tier leaf signals. */
export function augmentFeatureVector(embedding, ruleLabels, mode = "embedding") {
  if (mode === "embedding") return Array.from(embedding);
  if (mode !== "embedding+rule") throw new Error(`unknown feature mode ${mode}`);
  const out = new Array(embedding.length + RULE_FEATURE_DIM);
  for (let i = 0; i < embedding.length; i++) out[i] = embedding[i];
  const present = new Set(ruleLabels ?? []);
  for (let i = 0; i < LEAF_SPECS.length; i++) out[embedding.length + i] = present.has(LEAF_SPECS[i].label) ? 1 : 0;
  return out;
}

export function augmentFeatureRows(embeddings, rows, ruleLabelRows, mode = "embedding") {
  return embeddings.map((vec, i) => augmentFeatureVector(vec, ruleLabelRows?.[i] ?? [], mode));
}

/** Three-state supervision: stated positive; absent negative; absent conditional masked when its bucket has no stated leaf. */
export function buildTargets(rows) {
  const N = rows.length;
  const H = HEAD_COUNT;
  const Y = new Uint8Array(N * H);
  const M = new Uint8Array(N * H);
  for (let n = 0; n < N; n++) {
    const stated = new Set(rows[n].leaves);
    for (const label of stated) {
      if (!LEAF_SPEC_BY_LABEL.has(label)) throw new Error(`unknown corpus leaf ${label} in ${rows[n].id}`);
    }
    const bucketStated = new Set();
    for (const leaf of stated) bucketStated.add(LEAF_SPEC_BY_LABEL.get(leaf).detail);

    for (const top of TOP_KEYS) {
      let y = 0;
      if (top === "context") y = bucketStated.has("systemContext") || bucketStated.has("taskContext") ? 1 : 0;
      else if (top === "changeReq") y = bucketStated.has("functional") || bucketStated.has("target") || bucketStated.has("consequents") ? 1 : 0;
      else y = bucketStated.has("successCriterions") ? 1 : 0;
      const i = HEAD_LAYOUT.headIndex.get(`top::${top}`);
      Y[n * H + i] = y;
      M[n * H + i] = 1;
    }
    for (const detail of DETAIL_KEYS) {
      const i = HEAD_LAYOUT.headIndex.get(`detail::${detail}`);
      Y[n * H + i] = bucketStated.has(detail) ? 1 : 0;
      M[n * H + i] = 1;
    }
    for (const spec of LEAF_SPECS) {
      const i = HEAD_LAYOUT.headIndex.get(`leaf::${spec.key}`);
      const y = stated.has(spec.label) ? 1 : 0;
      Y[n * H + i] = y;
      if (y === 1) M[n * H + i] = 1;
      else if (spec.conditional && !bucketStated.has(spec.detail)) M[n * H + i] = 0;
      else M[n * H + i] = 1;
    }
  }
  return { Y, M, N, H };
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Deterministic multi-head logistic regression with mini-batch Adam and decoupled L2.
 * Rows are shuffled per epoch with a fixed seed. Positive classes are weighted per head.
 */
export function trainHeads({
  features, rows, epochs = 14, batchSize = 64, lr = 0.03, l2 = 0.01,
  positiveBoost = "sqrt", seed = 20261223, featureMode = "embedding",
}) {
  if (!features?.length || features.length !== rows.length) throw new Error("trainHeads needs one feature row per row");
  const N = features.length;
  const D = features[0].length;
  const H = HEAD_COUNT;
  const { Y, M } = buildTargets(rows);

  const positiveCount = new Int32Array(H);
  const posW = new Float64Array(H);
  for (let h = 0; h < H; h++) {
    let pos = 0, neg = 0;
    for (let n = 0; n < N; n++) {
      if (M[n * H + h] === 0) continue;
      if (Y[n * H + h] === 1) pos++; else neg++;
    }
    positiveCount[h] = pos;
    if (positiveBoost === "sqrt") posW[h] = pos > 0 ? clamp(Math.sqrt(neg / pos), 1, 6) : 1;
    else if (positiveBoost === "balanced") posW[h] = pos > 0 ? clamp(neg / pos, 1, 12) : 1;
    else posW[h] = 1;
  }

  const W = new Float64Array(H * D);
  const B = new Float64Array(H);
  const mW = new Float64Array(H * D), vW = new Float64Array(H * D);
  const mB = new Float64Array(H), vB = new Float64Array(H);
  const beta1 = 0.9, beta2 = 0.999, eps = 1e-8;
  let adamStep = 0;
  const order = new Int32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;

  // Precompute per-head batch-weight sums per batch boundary? We compute cheaply per batch.
  const gW = new Float64Array(H * D);
  const gB = new Float64Array(H);
  const batchW = new Float64Array(H);
  let lastLoss = 0;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const rnd = mulberry32(seed + epoch * 0x9e3779b9);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    for (let start = 0; start < N; start += batchSize) {
      const end = Math.min(N, start + batchSize);
      const bs = end - start;
      gW.fill(0);
      gB.fill(0);
      batchW.fill(0);
      for (let bi = start; bi < end; bi++) {
        const n = order[bi];
        const off = n * H;
        for (let h = 0; h < H; h++) {
          if (M[off + h] === 0) continue;
          batchW[h] += Y[off + h] === 1 ? posW[h] : 1;
        }
      }
      let loss = 0;
      for (let bi = start; bi < end; bi++) {
        const n = order[bi];
        const x = features[n];
        const off = n * H;
        for (let h = 0; h < H; h++) {
          const mask = M[off + h];
          if (mask === 0) continue;
          const woff = h * D;
          let z = B[h];
          for (let d = 0; d < D; d++) z += W[woff + d] * x[d];
          const p = sigmoid(z);
          const y = Y[off + h];
          const sw = y === 1 ? posW[h] : 1;
          const denom = batchW[h] || 1;
          const bce = z > 0 ? z + Math.log(1 + Math.exp(-z)) : Math.log(1 + Math.exp(z));
          loss += (sw * (bce - y * z)) / denom;
          const dz = ((p - y) * sw) / denom;
          gB[h] += dz;
          for (let d = 0; d < D; d++) gW[woff + d] += dz * x[d];
        }
      }
      lastLoss = loss / Math.max(1, bs);
      adamStep++;
      const bc1 = 1 - Math.pow(beta1, adamStep);
      const bc2 = 1 - Math.pow(beta2, adamStep);
      for (let h = 0; h < H; h++) {
        const woff = h * D;
        for (let d = 0; d < D; d++) {
          const i = woff + d;
          const g = gW[i] + l2 * W[i];
          mW[i] = beta1 * mW[i] + (1 - beta1) * g;
          vW[i] = beta2 * vW[i] + (1 - beta2) * g * g;
          const mhat = mW[i] / bc1;
          const vhat = vW[i] / bc2;
          W[i] -= (lr * mhat) / (Math.sqrt(vhat) + eps);
        }
        const gb = gB[h];
        mB[h] = beta1 * mB[h] + (1 - beta1) * gb;
        vB[h] = beta2 * vB[h] + (1 - beta2) * gb * gb;
        const mhat = mB[h] / bc1;
        const vhat = vB[h] / bc2;
        B[h] -= (lr * mhat) / (Math.sqrt(vhat) + eps);
      }
    }
  }

  const weights = new Float32Array(H * D);
  for (let i = 0; i < weights.length; i++) weights[i] = W[i];
  const biases = new Float32Array(H);
  for (let h = 0; h < H; h++) biases[h] = B[h];

  return {
    version: "learned-heads-v2",
    rubricVersion: RUBRIC_VERSION,
    featureMode,
    dimension: D,
    embeddingDimension: D - (featureMode === "embedding+rule" ? RULE_FEATURE_DIM : 0),
    headKeys: HEAD_LAYOUT.headKeys,
    leaves: LEAF_SPECS.map((s) => ({ key: s.key, detail: s.detail, label: s.label, conditional: s.conditional, parentTop: s.parentTop })),
    weights,
    biases,
    training: {
      rows: N,
      epochs,
      batchSize,
      lr,
      l2,
      positiveBoost,
      seed,
      finalLoss: Number(lastLoss.toFixed(5)),
      positiveCounts: Object.fromEntries(HEAD_LAYOUT.headKeys.map((k, i) => [k, positiveCount[i]])),
    },
  };
}

export function computeLogits(model, vec) {
  if (vec.length !== model.dimension) throw new Error(`dimension mismatch: got ${vec.length}, expected ${model.dimension}`);
  const H = model.headKeys.length;
  const D = model.dimension;
  const out = new Float64Array(H);
  for (let h = 0; h < H; h++) {
    let z = model.biases[h];
    const off = h * D;
    for (let d = 0; d < D; d++) z += model.weights[off + d] * vec[d];
    out[h] = z;
  }
  return out;
}

export function logitsToMap(model, logits) {
  const idx = HEAD_LAYOUT.headIndex;
  const top = {};
  for (const k of TOP_KEYS) top[k] = logits[idx.get(`top::${k}`)];
  const detail = {};
  for (const k of DETAIL_KEYS) detail[k] = logits[idx.get(`detail::${k}`)];
  const leaf = {};
  for (const s of LEAF_SPECS) leaf[s.key] = logits[idx.get(`leaf::${s.key}`)];
  return { top, detail, leaf };
}

/**
 * One part scoring pass from precomputed head logits. Adds soft parent priors to each leaf logit,
 * compares against the calibrated per-leaf threshold and keeps the fired leaf set.
 */
export function scorePartFromLogits(model, split, policy = DEFAULT_HEAD_POLICY) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const topProb = Object.fromEntries(TOP_KEYS.map((k) => [k, sigmoid(split.top[k])]));
  const detailProb = Object.fromEntries(DETAIL_KEYS.map((k) => [k, sigmoid(split.detail[k])]));

  const leaves = {};
  const fired = [];
  let maxLeafGatedProb = 0;
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const zDetail = spec.detail === PROOF_KEY ? 0 : split.detail[spec.detail];
    const zTop = spec.parentTop ? split.top[spec.parentTop] : 0;
    const gatedLogit = zLeaf + cfg.alphaDetail * zDetail + cfg.alphaTop * zTop;
    const rawProb = sigmoid(zLeaf);
    const gatedProb = sigmoid(gatedLogit);
    const threshold = cfg.leafThresholds?.[spec.key] ?? cfg.leafThreshold;
    const present = gatedProb >= threshold;
    if (gatedProb > maxLeafGatedProb) maxLeafGatedProb = gatedProb;
    leaves[spec.key] = {
      detail: spec.detail, label: spec.label, conditional: spec.conditional,
      logit: zLeaf, gatedLogit, rawProb, gatedProb, threshold, present,
    };
    if (present) fired.push({ key: spec.key, detail: spec.detail, label: spec.label, conditional: spec.conditional, rawProb, gatedProb, threshold });
  }
  const topPresent = Object.fromEntries(TOP_KEYS.map((k) => [k, topProb[k] >= cfg.topThreshold]));
  const detailPresent = Object.fromEntries(DETAIL_KEYS.map((k) => [k, detailProb[k] >= cfg.detailThreshold]));
  return { rawLogits: split, topProb, detailProb, topPresent, detailPresent, leaves, fired, maxLeafGatedProb };
}

export function scorePartWithFeatures(model, features, policy = DEFAULT_HEAD_POLICY) {
  return scorePartFromLogits(model, logitsToMap(model, computeLogits(model, features)), policy);
}

/** Flat ablation: same leaf heads, no parent priors. */
export function scorePartFlatFromLogits(model, split, policy = DEFAULT_HEAD_POLICY) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const topProb = Object.fromEntries(TOP_KEYS.map((k) => [k, sigmoid(split.top[k])]));
  const detailProb = Object.fromEntries(DETAIL_KEYS.map((k) => [k, sigmoid(split.detail[k])]));
  const leaves = {};
  const fired = [];
  let maxLeafGatedProb = 0;
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const rawProb = sigmoid(zLeaf);
    const threshold = cfg.leafThresholds?.[spec.key] ?? cfg.leafThreshold;
    const present = rawProb >= threshold;
    if (rawProb > maxLeafGatedProb) maxLeafGatedProb = rawProb;
    leaves[spec.key] = {
      detail: spec.detail, label: spec.label, conditional: spec.conditional,
      logit: zLeaf, gatedLogit: zLeaf, rawProb, gatedProb: rawProb, threshold, present,
    };
    if (present) fired.push({ key: spec.key, detail: spec.detail, label: spec.label, conditional: spec.conditional, rawProb, gatedProb: rawProb, threshold });
  }
  return {
    rawLogits: split, topProb, detailProb,
    topPresent: Object.fromEntries(TOP_KEYS.map((k) => [k, topProb[k] >= cfg.topThreshold])),
    detailPresent: Object.fromEntries(DETAIL_KEYS.map((k) => [k, detailProb[k] >= cfg.detailThreshold])),
    leaves, fired, maxLeafGatedProb,
  };
}

export function scorePartFlatWithFeatures(model, features, policy = DEFAULT_HEAD_POLICY) {
  return scorePartFlatFromLogits(model, logitsToMap(model, computeLogits(model, features)), policy);
}

export const CONFIDENCE_MODES = ["min-fired", "log-likelihood", "mean-margin", "mean-certainty"];

/**
 * Part confidence candidates. The engine uses the mode selected on calibration
 * data (policy.confidenceMode). Draft confidence is the minimum part confidence.
 * - min-fired: least-certain fired leaf, or one minus the largest leaf probability.
 * - log-likelihood: mean log-probability of every leaf decision, mapped by exp.
 * - mean-margin: mean threshold-normalized margin over all 40 leaf decisions.
 * - mean-certainty: mean max(p, 1-p) over all 40 leaf decisions.
 */
export function partConfidence(scored, mode = "min-fired") {
  const leaves = Object.values(scored.leaves);
  const maxProb = scored.maxLeafGatedProb ?? 0;
  // An empty prediction is never trusted: the draft falls back to the deterministic rule tier.
  if (!scored.fired.length) {
    return { confidence: 0, maxProb: Number(maxProb.toFixed(4)), firedCount: 0, mode };
  }
  let value;
  if (mode === "min-fired") {
    value = Math.min(...scored.fired.map((f) => f.gatedProb));
  } else if (mode === "log-likelihood") {
    let sum = 0;
    for (const l of leaves) {
      const p = clamp(l.gatedProb, 1e-6, 1 - 1e-6);
      sum += Math.log(l.present ? p : 1 - p);
    }
    value = Math.exp(sum / leaves.length);
  } else if (mode === "mean-margin") {
    let sum = 0;
    for (const l of leaves) {
      const t = clamp(l.threshold, 1e-6, 1 - 1e-6);
      const m = l.present ? (l.gatedProb - t) / (1 - t) : (t - l.gatedProb) / t;
      sum += clamp(m, 0, 1);
    }
    value = sum / leaves.length;
  } else if (mode === "mean-certainty") {
    let sum = 0;
    for (const l of leaves) sum += Math.max(l.gatedProb, 1 - l.gatedProb);
    value = sum / leaves.length;
  } else {
    throw new Error(`unknown confidence mode: ${mode}`);
  }
  return { confidence: Number(value.toFixed(4)), maxProb: Number(maxProb.toFixed(4)), firedCount: scored.fired.length, mode };
}

function prf(tp, fp, fn) {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp, fp, fn, support: tp + fn, precision: Number(precision.toFixed(4)), recall: Number(recall.toFixed(4)), f1: Number(f1.toFixed(4)) };
}

/** Evaluate part predictions on a split with a fixed policy. */
export function evaluatePartSplit({ model, features, rows, policy, mode = "hierarchical" }) {
  const score = mode === "flat" ? scorePartFlatWithFeatures : scorePartWithFeatures;
  const labelSets = {
    top: Object.fromEntries(TOP_KEYS.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])),
    detail: Object.fromEntries(DETAIL_KEYS.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])),
    leaf: Object.fromEntries(LEAF_SPECS.map((s) => [s.key, { tp: 0, fp: 0, fn: 0 }])),
  };
  const condCounts = { conditional: { tp: 0, fp: 0, fn: 0 }, nonConditional: { tp: 0, fp: 0, fn: 0 } };
  let brierSum = 0, brierCount = 0;
  let hierarchyRows = 0, parentSupportHits = 0, firedLeaves = 0;
  const reliabilityBins = Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, hi: (i + 1) / 10, count: 0, probSum: 0, posSum: 0 }));
  const perRow = [];

  for (let n = 0; n < rows.length; n++) {
    const row = rows[n];
    const res = score(model, features[n], policy);
    const stated = new Set(row.leaves);
    const bucketStated = new Set([...stated].map((l) => LEAF_SPEC_BY_LABEL.get(l).detail));
    const predTop = new Set(TOP_KEYS.filter((k) => res.topPresent[k]));
    const predDetail = new Set(DETAIL_KEYS.filter((k) => res.detailPresent[k]));
    const predLeaf = new Set(res.fired.map((f) => f.key));

    const trueTop = new Set();
    if (bucketStated.has("systemContext") || bucketStated.has("taskContext")) trueTop.add("context");
    if (bucketStated.has("functional") || bucketStated.has("target") || bucketStated.has("consequents")) trueTop.add("changeReq");
    if (bucketStated.has("successCriterions")) trueTop.add("successCriterions");
    for (const k of TOP_KEYS) {
      const p = predTop.has(k), t = trueTop.has(k);
      if (p && t) labelSets.top[k].tp++; else if (p && !t) labelSets.top[k].fp++; else if (!p && t) labelSets.top[k].fn++;
    }
    for (const k of DETAIL_KEYS) {
      const p = predDetail.has(k), t = bucketStated.has(k);
      if (p && t) labelSets.detail[k].tp++; else if (p && !t) labelSets.detail[k].fp++; else if (!p && t) labelSets.detail[k].fn++;
    }
    for (const spec of LEAF_SPECS) {
      const p = predLeaf.has(spec.key), t = stated.has(spec.label);
      const rec = labelSets.leaf[spec.key];
      if (p && t) rec.tp++; else if (p && !t) rec.fp++; else if (!p && t) rec.fn++;
      const group = spec.conditional ? condCounts.conditional : condCounts.nonConditional;
      if (p && t) group.tp++; else if (p && !t) group.fp++; else if (!p && t) group.fn++;
      const mask = t || !spec.conditional || bucketStated.has(spec.detail) ? 1 : 0;
      if (mask) {
        const prob = res.leaves[spec.key].gatedProb;
        const bit = t ? 1 : 0;
        brierSum += (prob - bit) * (prob - bit);
        brierCount++;
        const bin = reliabilityBins[Math.min(9, Math.floor(prob * 10))];
        bin.count++; bin.probSum += prob; bin.posSum += bit;
      }
    }
    for (const key of predLeaf) {
      const spec = LEAF_SPEC_BY_KEY.get(key);
      firedLeaves++;
      const parentSupport = spec.detail === PROOF_KEY ? predTop.has("successCriterions") : predDetail.has(spec.detail);
      if (parentSupport) parentSupportHits++;
    }
    hierarchyRows++;
    perRow.push({
      id: row.id,
      trueLeaves: [...stated],
      predLeaves: res.fired.map((f) => f.label),
      predLeafKeys: [...predLeaf],
      confidences: res.fired.map((f) => Number(f.gatedProb.toFixed(4))),
      confidence: partConfidence(res, policy?.confidenceMode ?? "min-fired").confidence,
    });
  }

  const summarize = (map) => {
    const perLabel = Object.fromEntries(Object.entries(map).map(([k, c]) => [k, prf(c.tp, c.fp, c.fn)]));
    const totals = Object.values(map).reduce((a, c) => ({ tp: a.tp + c.tp, fp: a.fp + c.fp, fn: a.fn + c.fn }), { tp: 0, fp: 0, fn: 0 });
    const micro = prf(totals.tp, totals.fp, totals.fn);
    const supported = Object.values(perLabel).filter((r) => r.support > 0);
    const macro = {
      supportLabels: supported.length,
      precision: Number((supported.reduce((s, r) => s + r.precision, 0) / (supported.length || 1)).toFixed(4)),
      recall: Number((supported.reduce((s, r) => s + r.recall, 0) / (supported.length || 1)).toFixed(4)),
      f1: Number((supported.reduce((s, r) => s + r.f1, 0) / (supported.length || 1)).toFixed(4)),
    };
    return { perLabel, micro, macro };
  };

  const brier = brierCount ? brierSum / brierCount : null;
  const ece = brierCount
    ? reliabilityBins.reduce((s, bin) => {
      if (!bin.count) return s;
      const avgProb = bin.probSum / bin.count;
      const avgPos = bin.posSum / bin.count;
      return s + (bin.count / brierCount) * Math.abs(avgProb - avgPos);
    }, 0)
    : null;
  return {
    mode,
    policy,
    rows: rows.length,
    top: summarize(labelSets.top),
    detail: summarize(labelSets.detail),
    leaf: summarize(labelSets.leaf),
    conditionalLeaves: {
      conditional: prf(condCounts.conditional.tp, condCounts.conditional.fp, condCounts.conditional.fn),
      nonConditional: prf(condCounts.nonConditional.tp, condCounts.nonConditional.fp, condCounts.nonConditional.fn),
    },
    calibration: {
      brier: brier === null ? null : Number(brier.toFixed(4)),
      ece: ece === null ? null : Number(ece.toFixed(4)),
      maskedObservations: brierCount,
      reliability: reliabilityBins.map((b) => ({
        range: `${b.lo.toFixed(1)}-${b.hi.toFixed(1)}`,
        count: b.count,
        meanProb: b.count ? Number((b.probSum / b.count).toFixed(4)) : null,
        empiricalRate: b.count ? Number((b.posSum / b.count).toFixed(4)) : null,
      })),
    },
    hierarchyConsistency: {
      rows: hierarchyRows,
      firedLeaves,
      firedLeavesWithParentSupport: parentSupportHits,
      parentSupportRate: firedLeaves ? Number((parentSupportHits / firedLeaves).toFixed(4)) : null,
    },
    perRow,
  };
}
