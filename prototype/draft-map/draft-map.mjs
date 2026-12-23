// Throwaway MVP of the shared neurosymbolic draft-map algorithm.
// One TypeSafe leaf-presence request per draft; scoring and suppression stay symbolic.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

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
const DETAIL_GLOSS = {
  ...Object.fromEntries(DETAIL_KEYS.map((d) => [d, snapshot.DETAIL_BANDS[d]?.gloss ?? d])),
  successCriterions: "proof that the change is complete",
};

export const LEAF_BUCKETS = LABEL_KEYS.map((bucket) => {
  const leaves = bucket === "successCriterions"
    ? snapshot.PROOF_LEAVES
    : snapshot.DETAIL_LEAVES[bucket];
  return {
    bucket,
    leaves: leaves.map((leaf) => ({
      detail: bucket,
      detailGloss: DETAIL_GLOSS[bucket],
      label: leaf.label,
      conditional: !!leaf.conditional,
      synonyms: leaf.synonyms ?? [],
      definition: leaf.definition ?? "",
      ambiguousCounterpart: leaf.ambiguousCounterpart ?? null,
    })),
  };
});

export const ALL_LEAVES = LEAF_BUCKETS.flatMap((b) => b.leaves);
const LEAF_BY_BUCKET = new Map(LEAF_BUCKETS.map((b) => [b.bucket, b.leaves]));
const BUCKET_ORDER = new Map(ALL_LEAVES.map((l, i) => [`${l.detail}::${l.label}`, i]));

export const leafKey = (leaf) => `${leaf.detail}::${leaf.label}`;

export const DEFAULT_ENGINE_POLICY = {
  leafPresentThreshold: 0.7,
  leafThresholds: null,
  applicabilityThreshold: 0.7,
  applicabilityThresholds: null,
};

const normalize = (s) => String(s).trim().toLowerCase();
const hashText = (text) => createHash("sha256").update(text, "utf8").digest("hex");
export const promptHash = (text) => hashText(text.trim().replace(/\r\n/g, "\n"));

function knownPresent(labels, bucket) {
  const known = new Map(LEAF_BY_BUCKET.get(bucket).map((l) => [normalize(l.label), l.label]));
  const out = new Set();
  for (const item of labels[bucket] ?? []) {
    const hit = known.get(normalize(item));
    if (hit) out.add(hit);
  }
  return [...out];
}

export function countLeaves(labels) {
  const details = {};
  for (const detail of DETAIL_KEYS) {
    details[detail] = knownPresent(labels, detail).length;
  }
  const proofKinds = knownPresent(labels, "successCriterions");
  return { details, proof: proofKinds.length, proofKinds };
}

/** Mirrors core/src/rubric.ts deriveTops over the canonical labels. */
export function deriveTops(labels) {
  const { details, proof, proofKinds } = countLeaves(labels);
  const contextUnion = details.systemContext + details.taskContext;
  const context = contextUnion === 0 ? 0 : contextUnion === 1 ? 10 : contextUnion === 2 ? 15 : 20;
  const hasIn = (detail, label) => knownPresent(labels, detail).some((l) => normalize(l) === normalize(label));
  const functionalHasCapability = hasIn("functional", "Capability");
  const functionalObligations = details.functional - (functionalHasCapability ? 1 : 0);
  const ground1 = functionalHasCapability && functionalObligations >= 1;
  const ground2 = hasIn("target", "Surface") && hasIn("target", "What changes there");
  const ground3 = FOOTPRINT_LABELS.some((l) => hasIn("consequents", l));
  const grounds = (ground1 ? 1 : 0) + (ground2 ? 1 : 0) + (ground3 ? 1 : 0);
  const changeReq = grounds === 0 ? 0 : grounds === 1 ? 10 : grounds === 2 ? 15 : 20;
  const namedTest = proofKinds.some((k) => normalize(k) === normalize("Named test or check"));
  const successCriterions = proof === 0 ? 0 : proof >= 2 || namedTest ? 20 : 15;
  return { context, changeReq, successCriterions };
}

export function weightedTotal(tops) {
  return Math.round((tops.context + 2 * tops.changeReq + tops.successCriterions) * 1.25);
}

export function levelForScore(score) {
  return score >= 80 ? "clear" : score >= 55 ? "needs-work" : "vague";
}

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
    for (const label of knownPresent(labels, bucket)) present.add(`${bucket}::${label}`);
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
      if (leaf.conditional) continue;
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

/** One in-memory draft-map engine. The provider owns the single network call. */
export function createDraftMapEngine({ provider, policy = {} } = {}) {
  if (!provider || typeof provider.classify !== "function") {
    throw new Error("createDraftMapEngine needs a provider with classify(text)");
  }
  const cfg = { ...DEFAULT_ENGINE_POLICY, ...policy };
  const isThreshold = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
  if (!isThreshold(cfg.leafPresentThreshold)) throw new Error("leafPresentThreshold must be in [0, 1]");
  if (!isThreshold(cfg.applicabilityThreshold)) throw new Error("applicabilityThreshold must be in [0, 1]");
  const hasLeafThresholds = cfg.leafThresholds != null;
  if (hasLeafThresholds) {
    for (const leaf of ALL_LEAVES) {
      const key = leafKey(leaf);
      if (!isThreshold(cfg.leafThresholds[key])) throw new Error(`missing or invalid leaf threshold for ${key}`);
    }
  }
  const hasApplicabilityThresholds = cfg.applicabilityThresholds != null;
  if (hasApplicabilityThresholds) {
    for (const bucket of LABEL_KEYS) {
      if (!isThreshold(cfg.applicabilityThresholds[bucket])) throw new Error(`missing or invalid applicability threshold for ${bucket}`);
    }
  }
  const stats = {
    draftRuns: 0,
    providerCalls: 0,
    providerFailures: 0,
    lastLatencyMs: null,
    disposed: false,
  };

  function reduceResult(text, result) {
    const hasApplicability = result.applicability != null;
    if (hasApplicability && typeof result.applicability !== "object") {
      throw new Error("provider returned invalid applicability probabilities");
    }
    if (hasApplicabilityThresholds && !hasApplicability) {
      throw new Error("applicability thresholds configured but provider returned no applicability probabilities");
    }
    const applicability = {};
    if (hasApplicability) {
      for (const bucket of LABEL_KEYS) {
        const probability = result.applicability[bucket];
        if (!isThreshold(probability)) throw new Error(`missing or invalid applicability probability for ${bucket}`);
        const threshold = hasApplicabilityThresholds ? cfg.applicabilityThresholds[bucket] : cfg.applicabilityThreshold;
        applicability[bucket] = {
          probability: Number(probability.toFixed(6)),
          threshold,
          passed: probability >= threshold,
        };
      }
    }

    const labels = Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
    const leafEvidence = [];
    for (const leaf of ALL_LEAVES) {
      const key = leafKey(leaf);
      const probability = result.probabilities?.[key];
      if (typeof probability !== "number" || !Number.isFinite(probability)) {
        throw new Error(`missing leaf probability for ${leaf.detail}::${leaf.label}`);
      }
      const threshold = hasLeafThresholds ? cfg.leafThresholds[key] : cfg.leafPresentThreshold;
      const bucketApplicability = applicability[leaf.detail] ?? null;
      const present = probability >= threshold && (!bucketApplicability || bucketApplicability.passed);
      if (present) labels[leaf.detail].push(leaf.label);
      leafEvidence.push({
        leaf: leaf.label,
        detail: leaf.detail,
        conditional: leaf.conditional,
        probability: Number(probability.toFixed(6)),
        threshold,
        present,
        ...(bucketApplicability ? {
          applicabilityProbability: bucketApplicability.probability,
          applicabilityThreshold: bucketApplicability.threshold,
          applicabilityPassed: bucketApplicability.passed,
        } : {}),
      });
    }

    const counts = countLeaves(labels);
    const tops = deriveTops(labels);
    const score = weightedTotal(tops);
    const assessedBuckets = [...LABEL_KEYS];
    const missing = rankMissingLeaves({ labels, details: counts.details, tops, assessedBuckets });
    return {
      promptHash: promptHash(text),
      rubricVersion: RUBRIC_VERSION,
      questionSetVersion: result.questionSetVersion ?? provider.questionSetVersion ?? null,
      questionSetHash: result.questionSetHash ?? provider.questionSetHash ?? null,
      modelId: result.model ?? provider.modelId ?? null,
      provider: {
        usage: result.usage ?? null,
        latencyMs: result.latencyMs ?? null,
      },
      leafEvidence,
      applicability: hasApplicability ? applicability : null,
      labels,
      details: counts.details,
      proofKinds: counts.proofKinds,
      tops,
      score,
      level: levelForScore(score),
      assessedBuckets,
      missing,
      unknownLeaves: [],
    };
  }

  async function analyzeDraft(draftText) {
    if (stats.disposed) throw new Error("draft-map engine disposed");
    stats.draftRuns++;
    const text = String(draftText ?? "");
    let result;
    stats.providerCalls++;
    try {
      result = await provider.classify(text);
      stats.lastLatencyMs = result.latencyMs ?? null;
    } catch (error) {
      stats.providerFailures++;
      throw error;
    }
    return reduceResult(text, result);
  }

  function dispose() {
    stats.disposed = true;
    provider.dispose?.();
  }

  function snapshotStats() {
    return { ...stats };
  }

  return { analyzeDraft, reduceResult, dispose, stats: snapshotStats, policy: cfg };
}

/** Apply a deterministic label perturbation to a clean map; used by the error-injection block. */
export function perturbDraftMap(map, mode, seed) {
  const next = {
    ...map,
    labels: Object.fromEntries(LABEL_KEYS.map((k) => [k, [...(map.labels[k] ?? [])]])),
    leafEvidence: map.leafEvidence ? [...map.leafEvidence] : [],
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
