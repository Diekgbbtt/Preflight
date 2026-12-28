// Throwaway MVP of the shared neurosymbolic draft-map algorithm.
// Pure orchestration over an injected embedder port. No production wiring.
// Lifecycle: bootstrap() greedily encodes every leaf attribute once; draft parts are embedded
// lazily and cached only in memory; dispose() clears every vector and cached map.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DEFAULT_HEAD_POLICY, LEAF_SPECS, LEAF_SPEC_BY_LABEL, scorePartWithModel, scorePartFlat } from "./heads.mjs";

const snapshot = JSON.parse(readFileSync(new URL("./rubric-snapshot.json", import.meta.url), "utf8"));

export const RUBRIC_VERSION = "v3";
export const DETAIL_KEYS = ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents"];
export const LABEL_KEYS = [...DETAIL_KEYS, "successCriterions"];
export const TOP_WEIGHTS = { context: 25, changeReq: 50, successCriterions: 25 };
const FOOTPRINT_LABELS = [
  "Named cross-component consequence",
  "Decision settled or delegated",
  "Work order",
  "Rollback or migration path",
  "Priority among asks",
];

const detailGloss = (detail) => snapshot.DETAIL_BANDS[detail]?.gloss
  ?? (detail === "successCriterions" ? "how done is proven" : detail);

function leafPrototypeTexts(bucket, leaf) {
  const gloss = detailGloss(bucket);
  const synonyms = leaf.synonyms?.length ? ` (${leaf.synonyms.join("; ")})` : "";
  return [
    `${gloss}. ${leaf.label}${synonyms}`,
    leaf.definition ? `${leaf.label}: ${leaf.definition}` : "",
    leaf.countWhen ? `${leaf.label} counts when: ${leaf.countWhen}` : "",
    leaf.exclude ? `${leaf.label} does not count: ${leaf.exclude}` : "",
    leaf.boundaries ? `${leaf.label} boundaries: ${leaf.boundaries}` : "",
    leaf.defectGuard ? `${leaf.label} defect guard: ${leaf.defectGuard}` : "",
  ].filter((text) => text.trim());
}

export const LEAF_BUCKETS = LABEL_KEYS.map((bucket) => {
  const leaves = bucket === "successCriterions"
    ? snapshot.PROOF_LEAVES
    : snapshot.DETAIL_LEAVES[bucket];
  return {
    bucket,
    top: bucket === "systemContext" || bucket === "taskContext"
      ? "context"
      : bucket === "successCriterions"
        ? "successCriterions"
        : bucket === "nonFunctional"
          ? null
          : "changeReq",
    leaves: leaves.map((leaf) => ({
      detail: bucket,
      label: leaf.label,
      conditional: !!leaf.conditional,
      synonyms: leaf.synonyms ?? [],
      definition: leaf.definition ?? "",
      countWhen: leaf.countWhen ?? "",
      exclude: leaf.exclude ?? "",
      boundaries: leaf.boundaries ?? "",
      defectGuard: leaf.defectGuard ?? "",
      prototypeTexts: leafPrototypeTexts(bucket, leaf),
    })),
  };
});

export const ALL_LEAVES = LEAF_BUCKETS.flatMap((b) => b.leaves);
const LEAF_BY_BUCKET = new Map(LEAF_BUCKETS.map((b) => [b.bucket, b.leaves]));
const LEAF_BY_KEY = new Map(ALL_LEAVES.map((l) => [`${l.detail}::${l.label}`, l]));

export const DEFAULT_ENGINE_POLICY = {
  maxCachedPartVectors: 64,
  ...DEFAULT_HEAD_POLICY,
};

const norm = (s) => s.trim().toLowerCase();
const hashText = (text) => createHash("sha256").update(text, "utf8").digest("hex");
export const promptHash = (text) => hashText(text.trim().replace(/\r\n/g, "\n"));

export function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

/** Deterministic draft part splitter: lines, then sentence boundaries. Spans stay exact. */
export function splitDraftParts(text) {
  const parts = [];
  const push = (start, end) => {
    const raw = text.slice(start, end);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const offset = raw.indexOf(trimmed);
    parts.push({
      id: `p${parts.length + 1}`,
      text: trimmed,
      start: start + offset,
      end: start + offset + trimmed.length,
    });
  };
  const lineRe = /[^\n]+/g;
  let m;
  while ((m = lineRe.exec(text)) !== null) {
    const lineStart = m.index;
    const line = m[0];
    // Keep markdown bullets/lines whole when short; split typical prose sentences.
    const boundary = /[.!?;](?:\s+|$)/g;
    let last = 0;
    while ((m = boundary.exec(line)) !== null) {
      push(lineStart + last, lineStart + m.index + 1);
      last = m.index + m[0].length;
    }
    if (last < line.length) push(lineStart + last, lineStart + line.length);
  }
  return parts;
}

function splitLabelsPresent(labels, bucket, enumLeaves) {
  const list = Array.isArray(labels[bucket]) ? labels[bucket] : [];
  const enumMap = new Map(enumLeaves.map((l) => [norm(l.label), l.label]));
  const known = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const hit = enumMap.get(norm(item));
    if (hit) known.add(hit);
  }
  return [...known];
}

export function countLeaves(labels) {
  const details = {};
  for (const detail of DETAIL_KEYS) {
    details[detail] = splitLabelsPresent(labels, detail, LEAF_BY_BUCKET.get(detail)).length;
  }
  const proofKinds = splitLabelsPresent(labels, "successCriterions", LEAF_BY_BUCKET.get("successCriterions"));
  return { details, proof: proofKinds.length, proofKinds };
}

/** Mirrors core/src/rubric.ts deriveTops over the canonical labels. */
export function deriveTops(labels) {
  const { details, proof, proofKinds } = countLeaves(labels);
  const contextUnion = details.systemContext + details.taskContext;
  const context = contextUnion === 0 ? 0 : contextUnion === 1 ? 10 : contextUnion === 2 ? 15 : 20;
  const hasIn = (detail, label) => splitLabelsPresent(labels, detail, LEAF_BY_BUCKET.get(detail)).some((l) => norm(l) === norm(label));
  const functionalHasCapability = hasIn("functional", "Capability");
  const functionalObligations = details.functional - (functionalHasCapability ? 1 : 0);
  const ground1 = functionalHasCapability && functionalObligations >= 1;
  const ground2 = hasIn("target", "Surface") && hasIn("target", "What changes there");
  const ground3 = FOOTPRINT_LABELS.some((l) => hasIn("consequents", l));
  const grounds = (ground1 ? 1 : 0) + (ground2 ? 1 : 0) + (ground3 ? 1 : 0);
  const changeReq = grounds === 0 ? 0 : grounds === 1 ? 10 : grounds === 2 ? 15 : 20;
  const namedTest = proofKinds.some((k) => norm(k) === norm("Named test or check"));
  const successCriterions = proof === 0 ? 0 : proof >= 2 || namedTest ? 20 : 15;
  return { context, changeReq, successCriterions };
}

export function weightedTotal(tops) {
  return Math.round((tops.context + 2 * tops.changeReq + tops.successCriterions) * 1.25);
}

export function levelForScore(score) {
  return score >= 80 ? "clear" : score >= 55 ? "needs-work" : "vague";
}

const BUCKET_ORDER = new Map(ALL_LEAVES.map((l, i) => [`${l.detail}::${l.label}`, i]));

/**
 * Symbolic missing-leaf ranking, mirroring the deep review targeting chain:
 * weakest weighted top first, then highest-impact assessed detail, then leaf order.
 * Conditional leaves are stated-only and never reported as missing.
 */
export function rankMissingLeaves({ labels, details, tops, assessedBuckets }) {
  const assessed = new Set(assessedBuckets);
  const derivedTops = tops ?? deriveTops(labels);
  const detailScores = details ?? countLeaves(labels).details;
  const present = new Set();
  for (const bucket of LABEL_KEYS) {
    for (const label of splitLabelsPresent(labels, bucket, LEAF_BY_BUCKET.get(bucket))) {
      present.add(`${bucket}::${label}`);
    }
  }
  const missing = [];
  for (const bucket of LABEL_KEYS) {
    if (!assessed.has(bucket)) continue;
    const top = bucket === "successCriterions" ? "successCriterions"
      : bucket === "systemContext" || bucket === "taskContext" ? "context"
        : bucket === "nonFunctional" ? null : "changeReq";
    if (!top) continue;
    const detailScore = bucket === "successCriterions" ? derivedTops.successCriterions : detailScores[bucket];
    for (const leaf of LEAF_BY_BUCKET.get(bucket)) {
      if (leaf.conditional) continue; // stated-only: absence neither helps nor hurts
      const key = `${bucket}::${leaf.label}`;
      if (present.has(key)) continue;
      const normalizedTop = derivedTops[top] / TOP_WEIGHTS[top];
      missing.push({
        detail: bucket,
        leaf: leaf.label,
        top,
        topScore: derivedTops[top],
        topWeight: TOP_WEIGHTS[top],
        detailScore,
        normalizedTop: Number(normalizedTop.toFixed(4)),
        weakness: Number((1 - normalizedTop).toFixed(4)),
        order: BUCKET_ORDER.get(key) ?? 999,
      });
    }
  }
  missing.sort((a, b) =>
    a.normalizedTop - b.normalizedTop ||
    TOP_WEIGHTS[b.top] - TOP_WEIGHTS[a.top] ||
    a.detailScore - b.detailScore ||
    a.order - b.order);
  return missing.map((m, i) => ({ rank: i + 1, ...m }));
}

/**
 * One in-memory draft-map engine. Lifecycle paired with the extension/process that owns it.
 * Two phases: one lazy embedding pass per draft part, then shallow hierarchical heads.
 * Model weights and part vectors stay in memory only; dispose clears both engine references.
 */
export function createDraftMapEngine({ embedder, model, mode = "hierarchical", policy = {} } = {}) {
  if (!embedder) throw new Error("createDraftMapEngine needs an embedder");
  if (!model) throw new Error("createDraftMapEngine needs a trained shallow-head model");
  const cfg = { ...DEFAULT_ENGINE_POLICY, ...policy };
  const scorePart = mode === "flat" ? scorePartFlat : scorePartWithModel;
  const partCache = new Map(); // content hash -> vector, bounded LRU, memory only
  let activeModel = model;
  const modelParameters = model.weights.length + model.biases.length;

  // verify the model carries exactly the canonical 40 leaves and 49 heads
  const modelLeafLabels = new Set(model.leaves.map((l) => l.label));
  if (model.leaves.length !== ALL_LEAVES.length || !ALL_LEAVES.every((l) => modelLeafLabels.has(l.label))) {
    throw new Error("shallow-head model leaves do not match the rubric snapshot");
  }

  const stats = {
    bootstrapped: false,
    modelHeads: model.headKeys.length,
    modelParameters,
    partCacheHits: 0,
    partCacheMisses: 0,
    partEmbeddingsCreated: 0,
    partCacheEvictions: 0,
    draftRuns: 0,
    partsScored: 0,
    leafFires: 0,
    fallbackFires: 0,
    disposed: false,
  };

  async function bootstrap() {
    if (stats.disposed) throw new Error("draft-map engine disposed");
    if (stats.bootstrapped) return { heads: stats.modelHeads, parameters: modelParameters };
    if (!activeModel) throw new Error("draft-map engine has no model");
    stats.bootstrapped = true;
    return { heads: stats.modelHeads, parameters: modelParameters };
  }

  async function embedPart(part) {
    const key = hashText(part.text);
    if (partCache.has(key)) {
      stats.partCacheHits++;
      const value = partCache.get(key);
      partCache.delete(key);
      partCache.set(key, value);
      return value;
    }
    stats.partCacheMisses++;
    const [vec] = await embedder.embed([part.text]);
    stats.partEmbeddingsCreated++;
    partCache.set(key, vec);
    while (partCache.size > cfg.maxCachedPartVectors) {
      const oldest = partCache.keys().next().value;
      partCache.delete(oldest);
      stats.partCacheEvictions++;
    }
    return vec;
  }

  async function analyzeDraft(draftText) {
    if (stats.disposed) throw new Error("draft-map engine disposed");
    if (!activeModel) throw new Error("draft-map engine has no model");
    if (!stats.bootstrapped) await bootstrap();
    stats.draftRuns++;
    const text = String(draftText ?? "");
    const rawParts = splitDraftParts(text);
    const parts = [];
    const labels = Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
    const evidence = [];
    const topHeadMax = { context: 0, changeReq: 0, successCriterions: 0 };
    const detailHeadMax = Object.fromEntries(DETAIL_KEYS.map((k) => [k, 0]));

    for (const part of rawParts) {
      const vec = await embedPart(part);
      const scored = scorePart(activeModel, vec, cfg);
      stats.partsScored++;
      const allDetailProbs = { ...scored.detailProb, successCriterions: scored.topProb.successCriterions };
      for (const k of Object.keys(topHeadMax)) topHeadMax[k] = Math.max(topHeadMax[k], scored.topProb[k]);
      for (const k of DETAIL_KEYS) detailHeadMax[k] = Math.max(detailHeadMax[k], scored.detailProb[k]);

      let bestBucket = null;
      let bestScore = -Infinity;
      for (const bucket of LABEL_KEYS) {
        const s = allDetailProbs[bucket] ?? 0;
        if (s > bestScore) { bestScore = s; bestBucket = bucket; }
      }

      const fired = scored.fired.map((f) => ({
        key: f.key,
        detail: f.detail,
        label: f.label,
        conditional: f.conditional,
        rawProb: Number(f.rawProb.toFixed(4)),
        gatedProb: Number(f.gatedProb.toFixed(4)),
        viaFallback: f.viaFallback,
      }));
      for (const hit of fired) {
        const list = labels[hit.detail];
        if (!list.includes(hit.label)) list.push(hit.label);
        evidence.push({
          leaf: hit.label,
          detail: hit.detail,
          key: hit.key,
          partId: part.id,
          span: { start: part.start, end: part.end },
          rawProb: hit.rawProb,
          gatedProb: hit.gatedProb,
          viaFallback: hit.viaFallback,
        });
        stats.leafFires++;
        if (hit.viaFallback) stats.fallbackFires++;
      }
      parts.push({
        ...part,
        detail: bestBucket,
        detailScore: Number(bestScore.toFixed(4)),
        topProb: Object.fromEntries(Object.entries(scored.topProb).map(([k, v]) => [k, Number(v.toFixed(4))])),
        detailProb: Object.fromEntries(Object.entries(allDetailProbs).map(([k, v]) => [k, Number(v.toFixed(4))])),
        firedLeaves: fired,
      });
    }

    const counts = countLeaves(labels);
    const tops = deriveTops(labels);
    const score = weightedTotal(tops);
    // Every shallow head runs on every part, so all seven buckets are assessed.
    const assessedBuckets = LABEL_KEYS;
    const missing = rankMissingLeaves({ labels, details: counts.details, tops, assessedBuckets });
    return {
      promptHash: promptHash(text),
      rubricVersion: RUBRIC_VERSION,
      modelId: embedder.modelId,
      modelDtype: embedder.dtype,
      labellerMode: mode,
      parts,
      labels,
      details: counts.details,
      proofKinds: counts.proofKinds,
      tops,
      score,
      level: levelForScore(score),
      assessedBuckets,
      missing,
      unknownLeaves: [],
      evidence,
      headScores: {
        top: Object.fromEntries(Object.entries(topHeadMax).map(([k, v]) => [k, Number(v.toFixed(4))])),
        detail: Object.fromEntries(Object.entries(detailHeadMax).map(([k, v]) => [k, Number(v.toFixed(4))])),
      },
    };
  }

  function dispose() {
    stats.disposed = true;
    activeModel = null;
    partCache.clear();
  }

  function snapshotStats() {
    return {
      ...stats,
      retainedModelParameters: activeModel ? modelParameters : 0,
      retainedPartVectors: partCache.size,
    };
  }

  return { bootstrap, analyzeDraft, dispose, stats: snapshotStats, policy: cfg, mode };
}

/** Apply a deterministic label perturbation to a clean map; used by the error-injection block. */
export function perturbDraftMap(map, mode, seed) {
  const next = {
    ...map,
    labels: Object.fromEntries(LABEL_KEYS.map((k) => [k, [...(map.labels[k] ?? [])]])),
    evidence: [...map.evidence],
  };
  let s = (seed >>> 0) || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  const present = [];
  for (const bucket of LABEL_KEYS) for (const leaf of next.labels[bucket]) present.push([bucket, leaf]);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  if (mode === "detail_swap" && present.length > 0) {
    const [bucket, leaf] = pick(present);
    const other = DETAIL_KEYS.find((d) => d !== bucket) ?? "systemContext";
    next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
    const targetLeaf = LEAF_BY_BUCKET.get(other).find((l) => !l.conditional) ?? LEAF_BY_BUCKET.get(other)[0];
    if (!next.labels[other].includes(targetLeaf.label)) next.labels[other].push(targetLeaf.label);
  } else if (mode === "part_drop" && present.length > 0) {
    const [bucket, leaf] = pick(present);
    next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
  } else if (mode === "threshold_noise") {
    if (present.length > 0 && rnd() < 0.5) {
      const [bucket, leaf] = pick(present);
      next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
    } else {
      const missing = map.missing.filter((m) => !next.labels[m.detail].includes(m.leaf));
      if (missing.length > 0) {
        const hit = pick(missing);
        next.labels[hit.detail].push(hit.leaf);
      }
    }
  } else if (mode === "false_present") {
    const missing = map.missing.filter((m) => !next.labels[m.detail].includes(m.leaf));
    if (missing.length > 0) {
      const hit = pick(missing);
      next.labels[hit.detail].push(hit.leaf);
    }
  }
  const details = countLeaves(next.labels).details;
  const tops = deriveTops(next.labels);
  next.details = details;
  next.tops = tops;
  next.score = weightedTotal(tops);
  next.level = levelForScore(next.score);
  next.missing = rankMissingLeaves({
    labels: next.labels,
    details,
    tops,
    assessedBuckets: map.assessedBuckets,
  });
  return next;
}
