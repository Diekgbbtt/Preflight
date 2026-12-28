// Throwaway layered-rubric helpers for the standalone rule-tier prototype.
// Mirror of core/src/rubric.ts plus the prototype's copy/ranking helpers.
// No production wiring. Pure functions over the frozen rubric snapshot.
import snapshot from "./rubric-snapshot.json" with { type: "json" };

export const RUBRIC_VERSION = "v3";
export const DETAIL_KEYS = ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents"];
export const LABEL_KEYS = [...DETAIL_KEYS, "successCriterions"];
export const TOP_KEYS = ["context", "changeReq", "successCriterions"];
export const TOP_WEIGHTS = { context: 25, changeReq: 50, successCriterions: 25 };
export const FOOTPRINT_LABELS = [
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
  const leaves = bucket === "successCriterions" ? snapshot.PROOF_LEAVES : snapshot.DETAIL_LEAVES[bucket];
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

const norm = (s) => String(s).trim().toLowerCase();

export function promptHash(text) {
  const value = String(text ?? "").trim().replace(/\r\n/g, "\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a-${h.toString(16).padStart(8, "0")}`;
}

export function splitLabelsPresent(labels, bucket, enumLeaves) {
  const list = Array.isArray(labels?.[bucket]) ? labels[bucket] : [];
  const enumMap = new Map(enumLeaves.map((l) => [norm(l.label), l.label]));
  const known = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const hit = enumMap.get(norm(item));
    if (hit) known.add(hit);
  }
  return [...known];
}

export function splitLabelsUnknown(labels, bucket, enumLeaves) {
  const list = Array.isArray(labels?.[bucket]) ? labels[bucket] : [];
  const enumSet = new Set(enumLeaves.map((l) => norm(l.label)));
  return list.filter((item) => typeof item === "string" && item.trim() && !enumSet.has(norm(item)));
}

export function countLeaves(labels) {
  const details = {};
  const unknown = {};
  for (const detail of DETAIL_KEYS) {
    details[detail] = splitLabelsPresent(labels, detail, LEAF_BY_BUCKET.get(detail)).length;
    unknown[detail] = splitLabelsUnknown(labels, detail, LEAF_BY_BUCKET.get(detail));
  }
  const proofKinds = splitLabelsPresent(labels, "successCriterions", LEAF_BY_BUCKET.get("successCriterions"));
  unknown.successCriterions = splitLabelsUnknown(labels, "successCriterions", LEAF_BY_BUCKET.get("successCriterions"));
  return { details, proof: proofKinds.length, proofKinds, unknown };
}

/** Exact mirror of core/src/rubric.ts deriveTops over the canonical labels. */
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

/** Detail bands from the snapshot tables. Extra options carry signals the label count cannot see. */
export function deriveDetails(labels, opts = {}) {
  const { details } = countLeaves(labels);
  const has = (bucket, label) =>
    splitLabelsPresent(labels, bucket, LEAF_BY_BUCKET.get(bucket)).some((l) => norm(l) === norm(label));
  const ctxLeaves = details.systemContext + details.taskContext;
  const context = ctxLeaves === 0 ? 0 : ctxLeaves === 1 ? 10 : ctxLeaves === 2 ? 15 : 20;

  // The detail band tables are leaf-count tables except functional and target.
  const systemContext = details.systemContext === 0
    ? 0
    : details.systemContext === 1
      ? (opts.systemWholeProductOnly ? 5 : 10)
      : details.systemContext === 2 ? 15 : 20;
  const taskContext = details.taskContext === 0 ? 0 : details.taskContext === 1 ? 10 : details.taskContext === 2 ? 15 : 20;

  let functional;
  if (!has("functional", "Capability")) {
    functional = details.functional === 0 ? 0 : 5;
  } else {
    const obligations = details.functional - 1;
    functional = obligations === 0 ? 10 : obligations <= 2 ? 15 : 20;
  }

  const nonFunctional = details.nonFunctional === 0 ? 0 : details.nonFunctional === 1 ? 10 : details.nonFunctional === 2 ? 15 : 20;

  const hasSurface = has("target", "Surface");
  const hasWhat = has("target", "What changes there");
  const hasIntegration = has("target", "Integration point or new-code bound");
  let target;
  if (details.target === 0) target = 0;
  else if (hasIntegration && hasSurface) target = 20;
  else if (hasSurface && hasWhat) target = 15;
  else if (hasIntegration) target = 15;
  else if (hasSurface) target = opts.targetWholeProductOnly ? 5 : 10;
  else target = 5;

  const conseqCount = details.consequents;
  let consequents;
  if (conseqCount === 0) consequents = 0;
  else if (conseqCount === 1) consequents = 5;
  else if (conseqCount === 2) consequents = 10;
  else if (conseqCount === 3) consequents = has("consequents", "Named cross-component consequence") ? 20 : 15;
  else consequents = 20;

  return { systemContext, taskContext, functional, nonFunctional, target, consequents, context };
}

export function weightedTotal(tops) {
  return Math.round((tops.context + 2 * tops.changeReq + tops.successCriterions) * 1.25);
}

export function levelForScore(score) {
  return score >= 80 ? "clear" : score >= 55 ? "needs-work" : "vague";
}

const BUCKET_ORDER = new Map(ALL_LEAVES.map((l, i) => [`${l.detail}::${l.label}`, i]));

/** Symbolic missing-leaf ranking, mirroring the deep review targeting chain. Conditional leaves are stated-only. */
export function rankMissingLeaves({ labels, details, tops, assessedBuckets = LABEL_KEYS }) {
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
    const top = bucket === "successCriterions"
      ? "successCriterions"
      : bucket === "systemContext" || bucket === "taskContext"
        ? "context"
        : bucket === "nonFunctional"
          ? null
          : "changeReq";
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

export function emptyLabels() {
  return Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
}

export function canonicalLeafLabel(label) {
  const hit = ALL_LEAVES.find((l) => norm(l.label) === norm(label));
  return hit ? { detail: hit.detail, label: hit.label } : null;
}

export { LEAF_BY_KEY, LEAF_BY_BUCKET };
