// Shallow hierarchical heads over local part embeddings for the throwaway draft-map prototype.
// Pure math: rubric layout, training targets, deterministic Adam training, part scoring and metrics.
// No production wiring. Weights and vectors live in memory only.
import { readFileSync } from "node:fs";

const snapshot = JSON.parse(readFileSync(new URL("./rubric-snapshot.json", import.meta.url), "utf8"));

export const RUBRIC_VERSION = "v3";
export const DETAIL_KEYS = ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents"];
export const BUCKET_KEYS = [...DETAIL_KEYS, "successCriterions"];
export const TOP_KEYS = ["context", "changeReq", "successCriterions"];
export const TOP_WEIGHTS = { context: 25, changeReq: 50, successCriterions: 25 };
export const PROOF_KEY = "successCriterions";

const TOP_FOR_BUCKET = {
  systemContext: "context",
  taskContext: "context",
  functional: "changeReq",
  nonFunctional: null,
  target: "changeReq",
  consequents: "changeReq",
  successCriterions: "successCriterions",
};

export const LEAF_SPECS = BUCKET_KEYS.flatMap((bucket) => {
  const leaves = bucket === PROOF_KEY ? snapshot.PROOF_LEAVES : snapshot.DETAIL_LEAVES[bucket];
  return leaves.map((leaf) => ({
    key: `${bucket}::${leaf.label}`,
    detail: bucket,
    label: leaf.label,
    conditional: !!leaf.conditional,
    parentTop: TOP_FOR_BUCKET[bucket],
  }));
});

export const LEAF_SPEC_BY_KEY = new Map(LEAF_SPECS.map((s) => [s.key, s]));
export const LEAF_SPEC_BY_LABEL = new Map(LEAF_SPECS.map((s) => [s.label, s]));

/** Head layout: 3 top heads, 6 detail heads, 40 leaf heads = 49 heads. */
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

/**
 * Three-state supervision for one part row.
 * stated = 1; not stated = 0 with loss mask 1; not applicable or unknown = loss mask 0.
 * Conditional leaves are masked for negative loss when their bucket has no stated leaf in the part.
 */
export function buildTargets(rows) {
  const N = rows.length;
  const H = HEAD_COUNT;
  const Y = new Float64Array(N * H);
  const M = new Float64Array(N * H);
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
      if (y === 1) {
        M[n * H + i] = 1;
      } else if (spec.conditional && !bucketStated.has(spec.detail)) {
        M[n * H + i] = 0; // conditional absence is not applicable or unknown
      } else {
        M[n * H + i] = 1;
      }
    }
  }
  return { Y, M, N, H };
}

/**
 * Deterministic multi-head logistic regression with Adam and decoupled L2.
 * All heads train together over the frozen train split.
 */
export function trainHeads({ embeddings, rows, iterations = 600, lr = 0.05, l2 = 0.05, positiveBoost = "sqrt" }) {
  if (!embeddings?.length || embeddings.length !== rows.length) throw new Error("trainHeads needs one embedding per row");
  const N = rows.length;
  const D = embeddings[0].length;
  const H = HEAD_COUNT;
  const { Y, M } = buildTargets(rows);

  const X = new Float64Array(N * D);
  for (let n = 0; n < N; n++) {
    const e = embeddings[n];
    for (let d = 0; d < D; d++) X[n * D + d] = e[d];
  }

  const posW = new Float64Array(H);
  const maskWeightSum = new Float64Array(H);
  const positiveCount = new Int32Array(H);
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
    let sum = 0;
    for (let n = 0; n < N; n++) {
      if (M[n * H + h] === 0) continue;
      sum += Y[n * H + h] === 1 ? posW[h] : 1;
    }
    maskWeightSum[h] = sum || 1;
  }

  const W = new Float64Array(H * D);
  const B = new Float64Array(H);
  const mW = new Float64Array(H * D), vW = new Float64Array(H * D);
  const mB = new Float64Array(H), vB = new Float64Array(H);
  const beta1 = 0.9, beta2 = 0.999, eps = 1e-8;
  const logits = new Float64Array(N * H);
  const gW = new Float64Array(H * D);
  const gB = new Float64Array(H);
  let lastLoss = 0;

  for (let step = 1; step <= iterations; step++) {
    // forward
    for (let n = 0; n < N; n++) {
      const xoff = n * D;
      const loff = n * H;
      for (let h = 0; h < H; h++) {
        let z = B[h];
        const woff = h * D;
        for (let d = 0; d < D; d++) z += X[xoff + d] * W[woff + d];
        logits[loff + h] = z;
      }
    }
    // loss + backward
    gW.fill(0);
    gB.fill(0);
    let loss = 0;
    for (let n = 0; n < N; n++) {
      const xoff = n * D;
      const loff = n * H;
      for (let h = 0; h < H; h++) {
        const mask = M[loff + h];
        if (mask === 0) continue;
        const y = Y[loff + h];
        const z = logits[loff + h];
        const p = sigmoid(z);
        const sampleW = y === 1 ? posW[h] : 1;
        // numerically stable BCE with logits
        const bce = z > 0 ? z + Math.log(1 + Math.exp(-z)) : Math.log(1 + Math.exp(z));
        loss += (sampleW * (bce - y * z)) / maskWeightSum[h];
        const dz = ((p - y) * sampleW) / maskWeightSum[h];
        gB[h] += dz;
        const woff = h * D;
        for (let d = 0; d < D; d++) gW[woff + d] += dz * X[xoff + d];
      }
    }
    lastLoss = loss / N;
    // gradient clip for stability
    let gnorm = 0;
    for (let i = 0; i < gW.length; i++) gnorm += gW[i] * gW[i];
    gnorm = Math.sqrt(gnorm);
    const clip = gnorm > 5 ? 5 / gnorm : 1;
    const bc1 = 1 - Math.pow(beta1, step);
    const bc2 = 1 - Math.pow(beta2, step);
    for (let h = 0; h < H; h++) {
      const woff = h * D;
      for (let d = 0; d < D; d++) {
        const i = woff + d;
        const g = gW[i] * clip + l2 * W[i];
        mW[i] = beta1 * mW[i] + (1 - beta1) * g;
        vW[i] = beta2 * vW[i] + (1 - beta2) * g * g;
        const mhat = mW[i] / bc1;
        const vhat = vW[i] / bc2;
        W[i] -= (lr * mhat) / (Math.sqrt(vhat) + eps);
      }
      const gb = gB[h] * clip;
      mB[h] = beta1 * mB[h] + (1 - beta1) * gb;
      vB[h] = beta2 * vB[h] + (1 - beta2) * gb * gb;
      const mhat = mB[h] / bc1;
      const vhat = vB[h] / bc2;
      B[h] -= (lr * mhat) / (Math.sqrt(vhat) + eps);
    }
  }

  const weights = new Float32Array(H * D);
  for (let i = 0; i < weights.length; i++) weights[i] = W[i];
  const biases = new Float32Array(H);
  for (let h = 0; h < H; h++) biases[h] = B[h];

  return {
    version: "shallow-heads-v1",
    rubricVersion: RUBRIC_VERSION,
    dimension: D,
    headKeys: HEAD_LAYOUT.headKeys,
    leaves: LEAF_SPECS.map((s) => ({ key: s.key, detail: s.detail, label: s.label, conditional: s.conditional, parentTop: s.parentTop })),
    weights,
    biases,
    training: {
      rows: N,
      iterations,
      lr,
      l2,
      positiveBoost,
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

export const DEFAULT_HEAD_POLICY = {
  alphaDetail: 0.5,
  alphaTop: 0.25,
  leafThreshold: 0.5,
  fallbackThreshold: 0.9,
  detailThreshold: 0.5,
  topThreshold: 0.5,
};

/**
 * One part scoring pass from precomputed head logits. Runs all layer heads, adds soft parent
 * priors to each leaf logit and keeps a standalone fallback path: a leaf still fires when its
 * raw probability clears fallbackThreshold.
 */
export function scorePartFromLogits(model, split, policy = DEFAULT_HEAD_POLICY) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const topProb = Object.fromEntries(TOP_KEYS.map((k) => [k, sigmoid(split.top[k])]));
  const detailProb = Object.fromEntries(DETAIL_KEYS.map((k) => [k, sigmoid(split.detail[k])]));

  const leaves = {};
  const fired = [];
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const zDetail = spec.detail === PROOF_KEY ? 0 : split.detail[spec.detail];
    const zTop = spec.parentTop ? split.top[spec.parentTop] : 0;
    const gatedLogit = zLeaf + cfg.alphaDetail * zDetail + cfg.alphaTop * zTop;
    const rawProb = sigmoid(zLeaf);
    const gatedProb = sigmoid(gatedLogit);
    const viaFallback = gatedProb < cfg.leafThreshold && rawProb >= cfg.fallbackThreshold;
    const present = gatedProb >= cfg.leafThreshold || viaFallback;
    leaves[spec.key] = {
      detail: spec.detail,
      label: spec.label,
      conditional: spec.conditional,
      logit: zLeaf,
      gatedLogit,
      rawProb,
      gatedProb,
      present,
      viaFallback,
    };
    if (present) fired.push({ key: spec.key, detail: spec.detail, label: spec.label, conditional: spec.conditional, rawProb, gatedProb, viaFallback });
  }
  const topPresent = Object.fromEntries(TOP_KEYS.map((k) => [k, topProb[k] >= cfg.topThreshold]));
  const detailPresent = Object.fromEntries(DETAIL_KEYS.map((k) => [k, detailProb[k] >= cfg.detailThreshold]));
  return { rawLogits: split, topProb, detailProb, topPresent, detailPresent, leaves, fired };
}

export function scorePartWithModel(model, vec, policy = DEFAULT_HEAD_POLICY) {
  return scorePartFromLogits(model, logitsToMap(model, computeLogits(model, vec)), policy);
}

/**
 * Flat ablation from precomputed logits: same leaf heads, no parent priors and no fallback path.
 */
export function scorePartFlatFromLogits(model, split, policy = DEFAULT_HEAD_POLICY) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const topProb = Object.fromEntries(TOP_KEYS.map((k) => [k, sigmoid(split.top[k])]));
  const detailProb = Object.fromEntries(DETAIL_KEYS.map((k) => [k, sigmoid(split.detail[k])]));
  const leaves = {};
  const fired = [];
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const rawProb = sigmoid(zLeaf);
    const present = rawProb >= cfg.leafThreshold;
    leaves[spec.key] = { detail: spec.detail, label: spec.label, conditional: spec.conditional, logit: zLeaf, gatedLogit: zLeaf, rawProb, gatedProb: rawProb, present, viaFallback: false };
    if (present) fired.push({ key: spec.key, detail: spec.detail, label: spec.label, conditional: spec.conditional, rawProb, gatedProb: rawProb, viaFallback: false });
  }
  const topPresent = Object.fromEntries(TOP_KEYS.map((k) => [k, topProb[k] >= cfg.topThreshold]));
  const detailPresent = Object.fromEntries(DETAIL_KEYS.map((k) => [k, detailProb[k] >= cfg.detailThreshold]));
  return { rawLogits: split, topProb, detailProb, topPresent, detailPresent, leaves, fired };
}

export function scorePartFlat(model, vec, policy = DEFAULT_HEAD_POLICY) {
  return scorePartFlatFromLogits(model, logitsToMap(model, computeLogits(model, vec)), policy);
}

function prf(tp, fp, fn) {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp, fp, fn, support: tp + fn, precision: Number(precision.toFixed(4)), recall: Number(recall.toFixed(4)), f1: Number(f1.toFixed(4)) };
}

/** Evaluate model predictions on a part-level split (test or calibration). */
export function evaluatePartSplit({ model, embeddings, rows, policy, mode = "hierarchical" }) {
  const score = mode === "flat" ? scorePartFlat : scorePartWithModel;
  const H = model.headKeys.length;
  const topKeys = TOP_KEYS;
  const labelSets = {
    top: Object.fromEntries(topKeys.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])),
    detail: Object.fromEntries(DETAIL_KEYS.map((k) => [k, { tp: 0, fp: 0, fn: 0 }])),
    leaf: Object.fromEntries(LEAF_SPECS.map((s) => [s.key, { tp: 0, fp: 0, fn: 0 }])),
  };
  const condCounts = { conditional: { tp: 0, fp: 0, fn: 0 }, nonConditional: { tp: 0, fp: 0, fn: 0 } };
  let brierSum = 0, brierCount = 0, fallbackFires = 0, gatedChanged = 0;
  let hierarchyRows = 0, leafImpliesDetailHits = 0, leafImpliesDetailTotal = 0;
  const reliabilityBins = Array.from({ length: 10 }, (_, i) => ({ lo: i / 10, hi: (i + 1) / 10, count: 0, probSum: 0, posSum: 0 }));
  const perRow = [];

  for (let n = 0; n < rows.length; n++) {
    const row = rows[n];
    const res = score(model, embeddings[n], policy);
    const stated = new Set(row.leaves);
    const bucketStated = new Set([...stated].map((l) => LEAF_SPEC_BY_LABEL.get(l).detail));
    const predTop = new Set(TOP_KEYS.filter((k) => res.topPresent[k]));
    const predDetail = new Set(DETAIL_KEYS.filter((k) => res.detailPresent[k]));
    const predLeaf = new Set(res.fired.map((f) => f.key));
    // derive top truth and detail truth from stated leaves
    const trueTop = new Set();
    if (bucketStated.has("systemContext") || bucketStated.has("taskContext")) trueTop.add("context");
    if (bucketStated.has("functional") || bucketStated.has("target") || bucketStated.has("consequents")) trueTop.add("changeReq");
    if (bucketStated.has("successCriterions")) trueTop.add("successCriterions");
    for (const k of topKeys) {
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
      if (res.fired.some((f) => f.key === spec.key && f.viaFallback)) fallbackFires++;
      // calibration uses raw leaf probabilities on masked supervision rows
      const mask = t || !spec.conditional || bucketStated.has(spec.detail) ? 1 : 0;
      if (mask) {
        const prob = res.leaves[spec.key].rawProb;
        const bit = t ? 1 : 0;
        brierSum += (prob - bit) * (prob - bit);
        brierCount++;
        const bin = reliabilityBins[Math.min(9, Math.floor(prob * 10))];
        bin.count++; bin.probSum += prob; bin.posSum += bit;
      }
    }
    // hierarchy consistency: every fired leaf must have the parent bucket or detail positive
    for (const key of predLeaf) {
      const spec = LEAF_SPEC_BY_KEY.get(key);
      leafImpliesDetailTotal++;
      const parentSupport = spec.detail === PROOF_KEY ? predTop.has("successCriterions") : predDetail.has(spec.detail);
      if (parentSupport) leafImpliesDetailHits++;
    }
    hierarchyRows++;
    const flatRes = mode === "hierarchical" ? scorePartFlat(model, embeddings[n], policy) : null;
    if (flatRes) {
      const flatSet = new Set(flatRes.fired.map((f) => f.key));
      for (const spec of LEAF_SPECS) {
        if (flatSet.has(spec.key) !== predLeaf.has(spec.key)) { gatedChanged++; break; }
      }
    }
    perRow.push({
      id: row.id,
      trueLeaves: [...stated],
      predLeaves: res.fired.map((f) => f.label),
      predLeafKeys: [...predLeaf],
      predTop: [...predTop],
      predDetail: [...predDetail],
      fallbackKeys: res.fired.filter((f) => f.viaFallback).map((f) => f.key),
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

  const top = summarize(labelSets.top);
  const detail = summarize(labelSets.detail);
  const leaf = summarize(labelSets.leaf);
  const brier = brierCount ? brierSum / brierCount : null;
  const ece = brierCount
    ? reliabilityBins.reduce((s, bin) => {
        if (!bin.count) return s;
        const avgProb = bin.probSum / bin.count;
        const avgPos = bin.posSum / bin.count;
        return s + (bin.count / brierCount) * Math.abs(avgProb - avgPos);
      }, 0)
    : null;
  const reliability = reliabilityBins.map((b) => ({
    range: `${b.lo.toFixed(1)}-${b.hi.toFixed(1)}`,
    count: b.count,
    meanProb: b.count ? Number((b.probSum / b.count).toFixed(4)) : null,
    empiricalRate: b.count ? Number((b.posSum / b.count).toFixed(4)) : null,
  }));
  return {
    mode,
    policy,
    rows: rows.length,
    top,
    detail,
    leaf,
    conditionalLeaves: { conditional: prf(condCounts.conditional.tp, condCounts.conditional.fp, condCounts.conditional.fn), nonConditional: prf(condCounts.nonConditional.tp, condCounts.nonConditional.fp, condCounts.nonConditional.fn) },
    calibration: {
      brier: brier === null ? null : Number(brier.toFixed(4)),
      ece: ece === null ? null : Number(ece.toFixed(4)),
      maskedObservations: brierCount,
      reliability,
    },
    hierarchyConsistency: {
      rows: hierarchyRows,
      firedLeavesWithParentSupport: leafImpliesDetailHits,
      firedLeaves: leafImpliesDetailTotal,
      parentSupportRate: leafImpliesDetailTotal ? Number((leafImpliesDetailHits / leafImpliesDetailTotal).toFixed(4)) : null,
      rowsChangedVersusFlat: gatedChanged,
      fallbackFires,
    },
    perRow,
  };
}
