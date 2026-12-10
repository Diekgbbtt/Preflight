// The single copy of the layered rubric data (v3): the leaf enums, the band
// tables, the weighted formula and the count cross-check.
// The prompt renders these enums; the parser derives and verifies from them.
// Collected in docs/research/cascade-attribute-collection.md; bands re-derived
// rule-first over the extended classes (plan decision D26).
import type { RubricDetail, RubricDetailDimensions, RubricLabels, RubricTop, RubricTopDimensions } from "./types";

/** One leaf attribute: the canonical label the prompt renders and the reply echoes, plus whether it is stated-only. */
export interface LeafAttribute {
  label: string;
  /** Stated-only: the prompt asks for it when it applies, and absence neither helps nor hurts. */
  conditional?: boolean;
}

export const DETAIL_LEAVES: Record<RubricDetail, ReadonlyArray<LeafAttribute>> = {
  systemContext: [
    { label: "Affected area" },
    { label: "Source of truth" },
    { label: "Workflow position" },
    { label: "Platform or environment fact", conditional: true },
    { label: "Scale or load fact", conditional: true },
    { label: "Term definition", conditional: true },
  ],
  taskContext: [
    { label: "Current behaviour or existing parts" },
    { label: "Contextual invariant" },
    { label: "Observed problem evidence", conditional: true },
    { label: "Stated assumption", conditional: true },
    { label: "Negative requirement or non-goal", conditional: true },
  ],
  functional: [
    { label: "Capability" },
    { label: "Beneficiary or applicability" },
    { label: "Input-output contract" },
    { label: "Worked example", conditional: true },
    { label: "Precedence or tie-break rule", conditional: true },
    { label: "Failure or exception behaviour", conditional: true },
  ],
  nonFunctional: [
    { label: "Performance limit", conditional: true },
    { label: "Security, privacy or safety obligation", conditional: true },
    { label: "Accessibility obligation", conditional: true },
    { label: "Usability or output-limit obligation", conditional: true },
    { label: "Compatibility or portability obligation", conditional: true },
    { label: "Consistency or determinism obligation", conditional: true },
    { label: "Scalability or capacity obligation", conditional: true },
    { label: "Resource or cost limit", conditional: true },
    { label: "Monitoring or observability obligation", conditional: true },
  ],
  target: [
    { label: "Surface" },
    { label: "What changes there" },
    { label: "Integration point or new-code bound" },
    { label: "Enumerated places", conditional: true },
    { label: "Disambiguated reference", conditional: true },
  ],
  consequents: [
    { label: "Named cross-component consequence" },
    { label: "Decision settled or delegated" },
    { label: "Work order" },
    { label: "Rollback or migration path", conditional: true },
    { label: "Priority among asks", conditional: true },
    { label: "Agent conduct rule", conditional: true },
  ],
};

/** The proof top's own enum: the three validated countables, with the synonym expressions the collector placed as variants. */
export const PROOF_LEAVES: ReadonlyArray<LeafAttribute> = [
  { label: "Named test or check" },
  { label: "Outcome statement" },
  { label: "Conditional behaviour with result" },
];

const norm = (label: string): string => label.trim().toLowerCase();

/** Keeps the labels the reply emitted, split into enum members and unknown extras. Unknown labels never change a count. */
function splitLabels(raw: unknown, enums: ReadonlyArray<LeafAttribute>): { known: string[]; unknown: string[] } {
  const list = Array.isArray(raw) ? raw : [];
  const known = new Set<string>();
  const unknown: string[] = [];
  const enumSet = new Set(enums.map((l) => norm(l.label)));
  for (const item of list) {
    if (typeof item !== "string") continue;
    const n = norm(item);
    if (enumSet.has(n)) known.add(item.trim());
    else unknown.push(item.trim());
  }
  return { known: [...known], unknown };
}

/** Counts the known labels per detail, plus the proof top's own enum. */
export function countLeaves(labels: Partial<RubricLabels>): {
  details: RubricDetailDimensions;
  proof: number;
  proofKinds: string[];
} {
  const details = {} as RubricDetailDimensions;
  for (const detail of Object.keys(DETAIL_LEAVES) as RubricDetail[]) {
    details[detail] = splitLabels(labels[detail], DETAIL_LEAVES[detail]).known.length;
  }
  const proofSplit = splitLabels(labels.successCriterions, PROOF_LEAVES);
  return { details, proof: proofSplit.known.length, proofKinds: proofSplit.known };
}

const FOOTPRINT_LABELS = [
  "Named cross-component consequence",
  "Decision settled or delegated",
  "Work order",
  "Rollback or migration path",
  "Priority among asks",
] as const;

/**
 * Top bands over the subtree unions, keeping the validated v3h anchors.
 * The changeReq top bands over its three grounds; the proof top keeps the
 * validated named-test anchor (a named test or check alone reaches 20).
 */
export function deriveTops(labels: Partial<RubricLabels>): RubricTopDimensions {
  const { details, proof, proofKinds } = countLeaves(labels);
  const contextUnion = details.systemContext + details.taskContext;
  const context = contextUnion === 0 ? 0 : contextUnion === 1 ? 10 : contextUnion === 2 ? 15 : 20;
  const hasIn = (detail: RubricDetail, label: string): boolean =>
    splitLabels(labels[detail], DETAIL_LEAVES[detail]).known.some((l) => norm(l) === norm(label));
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

/** The collective score: 25/50/25 top weights on a 0-100 scale (plan decision D21). */
export function weightedTotal(tops: RubricTopDimensions): number {
  return Math.round((tops.context + 2 * tops.changeReq + tops.successCriterions) * 1.25);
}

export type CrossCheckOutcome =
  | { status: "ok" }
  | { status: "flag"; top: RubricTop; reported: number; derived: number }
  | { status: "reject"; top: RubricTop; reported: number; derived: number };

/**
 * The count cross-check: exactly one step (5 points) from the count-derived
 * band is flagged, more than one step rejects the reply.
 * Anchors the bands define without countable material (a wish without a
 * subject; a hope; instructions only) stay consistent when the model emitted
 * no labels, because the count perspective has nothing to check there.
 */
export function crossCheckTops(tops: RubricTopDimensions, labels: Partial<RubricLabels>): CrossCheckOutcome {
  const derived = deriveTops(labels);
  const labelFreeAnchors: Record<RubricTop, ReadonlyArray<number>> = {
    context: [5],
    changeReq: [5],
    successCriterions: [5, 10],
  };
  const hasLabels = (top: RubricTop): boolean => {
    if (top === "successCriterions") return splitLabels(labels.successCriterions, PROOF_LEAVES).known.length > 0;
    if (top === "context")
      return (
        splitLabels(labels.systemContext, DETAIL_LEAVES.systemContext).known.length > 0 ||
        splitLabels(labels.taskContext, DETAIL_LEAVES.taskContext).known.length > 0
      );
    return (
      splitLabels(labels.functional, DETAIL_LEAVES.functional).known.length > 0 ||
      splitLabels(labels.target, DETAIL_LEAVES.target).known.length > 0 ||
      splitLabels(labels.consequents, DETAIL_LEAVES.consequents).known.length > 0
    );
  };
  for (const top of Object.keys(derived) as RubricTop[]) {
    const reported = tops[top];
    const expected = derived[top];
    if (reported === expected) continue;
    if (!hasLabels(top) && labelFreeAnchors[top].includes(reported)) continue;
    if (Math.abs(reported - expected) <= 5) return { status: "flag", top, reported, derived: expected };
    return { status: "reject", top, reported, derived: expected };
  }
  return { status: "ok" };
}
