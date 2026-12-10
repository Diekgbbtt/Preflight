import { describe, expect, it } from "vitest";
import { layeredRejection, parseLayeredScore } from "../src/schema";

const meta = { provider: "p", model: "m", thinkingEffort: "low", scoredAt: "2026-01-01T00:00:00.000Z" };

/** A layered reply whose labels and integers agree with the count-derived bands, so no flag and no rejection. */
const CONSISTENT_REPLY = JSON.stringify({
  dimensions: { context: 20, changeReq: 20, successCriterions: 15 },
  detail: { systemContext: 10, taskContext: 5, functional: 15, nonFunctional: 0, target: 15, consequents: 5 },
  attributes: {
    systemContext: ["Affected area", "Source of truth"],
    taskContext: ["Contextual invariant"],
    functional: ["Capability", "Input-output contract"],
    nonFunctional: [],
    target: ["Surface", "What changes there"],
    consequents: ["Work order"],
    successCriterions: ["Outcome statement"],
  },
  confidence: 0.8,
  issues: [],
  questions: [],
});

describe("parseLayeredScore", () => {
  it("parses a consistent layered reply to the weighted total 94 with the tops, details and labels", () => {
    const s = parseLayeredScore(CONSISTENT_REPLY, "p", meta);
    expect(s).not.toBeNull();
    expect(s?.dimensions).toEqual({ context: 20, changeReq: 20, successCriterions: 15 });
    expect(s?.details).toEqual({ systemContext: 10, taskContext: 5, functional: 15, nonFunctional: 0, target: 15, consequents: 5 });
    expect(s?.labels.systemContext).toEqual(["Affected area", "Source of truth"]);
    expect(s?.labels.successCriterions).toEqual(["Outcome statement"]);
    // The weighted formula: (20 + 2x20 + 15) x 1.25 = 93.75, rounded half-up.
    expect(s?.score).toBe(94);
    expect(s?.level).toBe("clear");
    expect(s?.crossCheck.status).toBe("ok");
  });

  it("flags a top exactly one step from its count-derived band and keeps the score", () => {
    // Functional has capability plus one obligation, so ground 1 holds; target and consequents hold nothing,
    // so the count-derived changeReq is 10 while the reply reports 15: exactly one step.
    const reply = JSON.stringify({
      dimensions: { context: 0, changeReq: 15, successCriterions: 0 },
      detail: { systemContext: 0, taskContext: 0, functional: 15, nonFunctional: 0, target: 0, consequents: 0 },
      attributes: {
        systemContext: [], taskContext: [],
        functional: ["Capability", "Input-output contract"],
        nonFunctional: [], target: [], consequents: [], successCriterions: [],
      },
    });
    const s = parseLayeredScore(reply, "p", meta);
    expect(s).not.toBeNull();
    expect(s?.crossCheck).toEqual({ status: "flag", top: "changeReq", reported: 15, derived: 10 });
    // (0 + 2x15 + 0) x 1.25 = 37.5 -> 38.
    expect(s?.score).toBe(38);
  });

  it("names the offending top and both integers in the rejection diagnostic", () => {
    // No labels anywhere, but the reply reports context 15 against a derived 0: two steps.
    const reply = JSON.stringify({
      dimensions: { context: 15, changeReq: 0, successCriterions: 0 },
      detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
      attributes: { systemContext: [], taskContext: [], functional: [], nonFunctional: [], target: [], consequents: [], successCriterions: [] },
    });
    expect(layeredRejection(reply)).toEqual({ kind: "cross-check", top: "context", reported: 15, derived: 0 });
    expect(layeredRejection("sorry, no")).toEqual({ kind: "malformed" });
    expect(layeredRejection(CONSISTENT_REPLY)).toBeNull();
  });

  it("rejects when any top drifts more than one step, even if another top only flags", () => {
    // context reports 15 with one leaf (one step: flag), proof reports 0 with two kinds (two steps: reject).
    const reply = JSON.stringify({
      dimensions: { context: 15, changeReq: 0, successCriterions: 0 },
      detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
      attributes: {
        systemContext: ["Affected area"], taskContext: [], functional: [], nonFunctional: [], target: [], consequents: [],
        successCriterions: ["Named test or check", "Outcome statement"],
      },
    });
    expect(parseLayeredScore(reply, "p", meta)).toBeNull();
    expect(layeredRejection(reply)).toEqual({ kind: "cross-check", top: "successCriterions", reported: 0, derived: 20 });
  });

  it.each([
    ["missing one top", JSON.stringify({ dimensions: { context: 15, changeReq: 15 }, detail: FULL_DETAILS, attributes: EMPTY_LABELS })],
    ["missing one detail", JSON.stringify({ dimensions: FULL_TOPS, detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0 }, attributes: EMPTY_LABELS })],
    ["non-step integer", JSON.stringify({ dimensions: { context: 13, changeReq: 0, successCriterions: 0 }, detail: FULL_DETAILS, attributes: EMPTY_LABELS })],
    ["out-of-range integer", JSON.stringify({ dimensions: { context: 25, changeReq: 0, successCriterions: 0 }, detail: FULL_DETAILS, attributes: EMPTY_LABELS })],
    ["no JSON object", "I am not JSON"],
  ])("rejects %s", (_name, reply) => {
    expect(parseLayeredScore(reply, "p", meta)).toBeNull();
  });

  it("tolerates a missing attribute field and drops a non-array label value without rejecting the score", () => {
    const withoutAttributes = JSON.stringify({ dimensions: { context: 0, changeReq: 0, successCriterions: 10 }, detail: FULL_DETAILS });
    const s1 = parseLayeredScore(withoutAttributes, "p", meta);
    expect(s1).not.toBeNull();
    // The proof top's 10 anchor is label-free by definition, so the reply stays consistent.
    expect(s1?.crossCheck.status).toBe("ok");
    expect(s1?.score).toBe(13);

    const badLabels = JSON.stringify({ dimensions: { context: 0, changeReq: 0, successCriterions: 0 }, detail: FULL_DETAILS, attributes: { systemContext: "Affected area" } });
    const s2 = parseLayeredScore(badLabels, "p", meta);
    expect(s2).not.toBeNull();
    expect(s2?.labels.systemContext).toEqual([]);
  });

  it.each([
    ["all tops at their maximum", FULL_TOPS_REPLY_100, 100],
    ["only changeReq at its maximum", JSON.stringify({ dimensions: { context: 0, changeReq: 20, successCriterions: 0 }, detail: FULL_DETAILS, attributes: GROUNDS_3_LABELS }), 50],
    ["context and proof without changeReq", JSON.stringify({ dimensions: { context: 20, changeReq: 0, successCriterions: 20 }, detail: FULL_DETAILS, attributes: CONTEXT_PROOF_LABELS }), 50],
    ["all tops at zero", JSON.stringify({ dimensions: { context: 0, changeReq: 0, successCriterions: 0 }, detail: FULL_DETAILS, attributes: EMPTY_LABELS }), 0],
  ])("computes the weighted total for %s", (_name, reply, expected) => {
    const s = parseLayeredScore(reply, "p", meta);
    expect(s?.score).toBe(expected);
  });
});

const FULL_TOPS = { context: 20, changeReq: 20, successCriterions: 20 };
const FULL_DETAILS = { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 };
const EMPTY_LABELS = { systemContext: [], taskContext: [], functional: [], nonFunctional: [], target: [], consequents: [], successCriterions: [] };
/** Three grounds: capability with an obligation, surface with what changes, and a work order. */
const GROUNDS_3_LABELS = {
  systemContext: [], taskContext: [],
  functional: ["Capability", "Input-output contract"],
  nonFunctional: [], target: ["Surface", "What changes there"], consequents: ["Work order"], successCriterions: [],
};
/** Four context leaves and two proof kinds, with no changeReq labels anywhere. */
const CONTEXT_PROOF_LABELS = {
  systemContext: ["Affected area", "Source of truth"],
  taskContext: ["Current behaviour or existing parts", "Contextual invariant"],
  functional: [], nonFunctional: [], target: [], consequents: [],
  successCriterions: ["Named test or check", "Outcome statement"],
};
/** Tops at maximum need their label evidence: four context leaves, three grounds, two proof kinds. */
const GROUNDS_3_LABELS_EXTREME = {
  systemContext: ["Affected area", "Source of truth", "Workflow position", "Term definition"],
  taskContext: [],
  functional: ["Capability", "Input-output contract"],
  nonFunctional: [], target: ["Surface", "What changes there"], consequents: ["Work order"],
  successCriterions: ["Named test or check", "Outcome statement"],
};
const FULL_TOPS_REPLY_100 = JSON.stringify({ dimensions: FULL_TOPS, detail: FULL_DETAILS, attributes: GROUNDS_3_LABELS_EXTREME });
