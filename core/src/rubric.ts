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
  /** The synonym expressions the prompt lists so the model detects paraphrases as the same leaf. */
  synonyms?: ReadonlyArray<string>;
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

/**
 * The proof top's own enum: the three validated countables, with the synonym
 * expressions the collector placed as variants (spec amendment 1: they are
 * expressions of these leaves, not new leaves, so no validated truth changes).
 */
export const PROOF_LEAVES: ReadonlyArray<LeafAttribute> = [
  { label: "Named test or check", synonyms: ["a test named for this change even when phrased as part of the work", "a check command"] },
  { label: "Outcome statement", synonyms: ["the expected behaviour of a fix", "a measurable threshold"] },
  { label: "Conditional behaviour with result", synonyms: ["an edge case with its result", "an adversarial input with its expected result"] },
];

/** The per-detail gloss and band text the prompt renders under each checklist line. */
export const DETAIL_BANDS: Record<RubricDetail, { gloss: string; bands: string }> = {
  systemContext: {
    gloss: "the system around the task",
    bands: "0 = none; 5 = the product name only; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  },
  taskContext: {
    gloss: "the task's footing",
    bands: "0 = none; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  },
  functional: {
    gloss: "what must become true",
    bands: "0 = no requirement; 5 = a wish without a subject; 10 = the capability only; 15 = capability plus one or two obligations; 20 = capability plus three or more",
  },
  nonFunctional: {
    gloss: "quality attributes for this change, stated only",
    bands: "0 = none stated; 10 = one kind; 15 = two kinds; 20 = three or more kinds. Absence neither helps nor hurts",
  },
  target: {
    gloss: "where it lives",
    bands: "0 = none; 5 = only the whole product; 10 = one area with no code anchor; 15 = the surface and what changes there, or a name the material cannot confirm; 20 = the surface and either an integration point the material shows or an explicit new-code bound",
  },
  consequents: {
    gloss: "the change's footprint beyond the feature",
    bands: "0 = none addressed and an instance is possible; 5 = one kind; 10 = two kinds; 15 = three kinds; 20 = four or more kinds, or three kinds with the consequence named concretely",
  },
};

/** The three grounds of the changeReq top; the collector may extend them, the structure stays. */
export const CHANGE_REQ_GROUNDS: ReadonlyArray<{ name: string; text: string }> = [
  {
    name: "functional",
    text: "a capability stated together with at least one obligation (a beneficiary, a contract, a worked example, a precedence rule or exception behaviour)",
  },
  { name: "target grounding", text: "a surface named for the change together with what changes there" },
  {
    name: "footprint closure",
    text: "at least one of a named consequence, a settled or delegated decision, a work order, a rollback path or a priority",
  },
];

export const TOP_BANDS: Record<RubricTop, string> = {
  context: "band over the leaves present across systemContext and taskContext. 0 = none; 5 = the product name only; 10 = one leaf; 15 = two leaves; 20 = three or more leaves",
  changeReq: "band over the three grounds. 0 = none; 5 = a wish without a subject; 10 = one ground; 15 = two grounds; 20 = all three grounds, stated so the agent writes no guess",
  successCriterions:
    "The countables are the three labels above; a named test counts even when the draft phrases it as part of the work. 0 = none; 5 = only instructions or a restated capability; 10 = a hope such as \"should work\"; 15 = one countable kind; 20 = a named test or check, or two kinds",
};

const renderLeaf = (leaf: LeafAttribute): string => {
  const base = leaf.conditional ? `${leaf.label} (stated only; absence neither helps nor hurts)` : leaf.label;
  return leaf.synonyms ? `${base} [${leaf.synonyms.join(" | ")}]` : base;
};

/** Renders the six detail checklist lines from the enum data, so the prompt has one source of the labels. */
export function detailChecklists(): string {
  return (Object.keys(DETAIL_BANDS) as RubricDetail[])
    .map((detail) => {
      const band = DETAIL_BANDS[detail];
      return `- ${detail} (${band.gloss}): count: ${DETAIL_LEAVES[detail].map(renderLeaf).join("; ")}. ${band.bands}.`;
    })
    .join("\n");
}

/** Renders the proof top's leaf list, so the reply's successCriterions labels echo exactly these. */
export function proofChecklist(): string {
  return PROOF_LEAVES.map(renderLeaf).join("; ");
}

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
  // Every top is checked: a rejection anywhere rejects the whole reply, even when another top only flags.
  let flag: CrossCheckOutcome | null = null;
  for (const top of Object.keys(derived) as RubricTop[]) {
    const reported = tops[top];
    const expected = derived[top];
    if (reported === expected) continue;
    if (!hasLabels(top) && labelFreeAnchors[top].includes(reported)) continue;
    if (Math.abs(reported - expected) > 5) return { status: "reject", top, reported, derived: expected };
    flag = { status: "flag", top, reported, derived: expected };
  }
  return flag ?? { status: "ok" };
}
