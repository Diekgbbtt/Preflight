import { describe, expect, it } from "vitest";
import { GatePolicy, isFreshScore } from "../src/gate";
import { RUBRIC_VERSION, parseLayeredScore } from "../src/schema";
import type { LayeredScoreReport } from "../src/schema";

const meta = { provider: "p", model: "m", thinkingEffort: "low", scoredAt: "2026-01-01T00:00:00.000Z" };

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
});

const layered = (draft: string): LayeredScoreReport => parseLayeredScore(CONSISTENT_REPLY, draft, meta)!;

describe("the gate on a layered score", () => {
  it("treats a layered score of the current rubric version as fresh", () => {
    const score = layered("Fix the login bug");
    expect(score.rubricVersion).toBe(RUBRIC_VERSION);
    expect(isFreshScore(score, "Fix the login bug")).toBe(true);
  });

  it("treats a layered score of an older rubric version as stale", () => {
    const score = { ...layered("Fix the login bug"), rubricVersion: "v2" };
    expect(isFreshScore(score, "Fix the login bug")).toBe(false);
  });

  it("gates on the weighted total with the unchanged thresholds", () => {
    // 94 is above the 65 send-gate threshold: no score reason.
    const decision = GatePolicy.decide({ findings: [], questions: [], skipped: false, hardBlock: false }, layered("Fix the login bug"), { gateSending: true, threshold: 65 });
    expect(decision.action).toBe("send");
    // A total of 13 sits below it: the confirmation reason names the threshold.
    const low = JSON.stringify({
      dimensions: { context: 0, changeReq: 0, successCriterions: 10 },
      detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
      attributes: { systemContext: [], taskContext: [], functional: [], nonFunctional: [], target: [], consequents: [], successCriterions: [] },
    });
    const lowScore = parseLayeredScore(low, "d", meta)!;
    const lowDecision = GatePolicy.decide({ findings: [], questions: [], skipped: false, hardBlock: false }, lowScore, { gateSending: true, threshold: 65 });
    expect(lowDecision.action).toBe("confirm");
    expect(lowDecision.reasons).toContain("The specification score is below the confirmation threshold.");
  });
});
