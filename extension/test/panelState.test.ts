import { describe, expect, it } from "vitest";
import { INITIAL_STATE, transition, type PanelEvent, type PanelState } from "../src/panelState";

const run = (events: PanelEvent[], from: PanelState = INITIAL_STATE) => events.reduce(transition, from);
const typed = (fresh = false, hasScore = false): PanelEvent => ({ type: "input", changed: true, fresh, hasScore });

describe("score state", () => {
  it.each<[string, PanelEvent[], PanelState["score"]]>([
    ["starts idle", [], "idle"],
    ["typing without a score stays idle", [typed()], "idle"],
    ["a quick review is scoring", [typed(), { type: "reviewStarted", mode: "quick" }], "scoring"],
    ["a usable result is scored", [{ type: "reviewStarted", mode: "quick" }, { type: "reviewDone", mode: "quick", scored: true }], "scored"],
    ["a result without a score is an error", [{ type: "reviewStarted", mode: "quick" }, { type: "reviewDone", mode: "quick", scored: false }], "error"],
    ["a failure is an error", [{ type: "reviewStarted", mode: "quick" }, { type: "reviewFailed", mode: "quick" }], "error"],
    ["cancelling while scoring is idle", [{ type: "reviewStarted", mode: "quick" }, { type: "reviewCancelled", mode: "quick" }], "idle"],
    ["input after a score is stale", [{ type: "reviewDone", mode: "quick", scored: true }, typed(false, true)], "stale"],
    ["input back to the scored text is scored", [{ type: "reviewDone", mode: "quick", scored: true }, typed(false, true), typed(true, true)], "scored"],
    ["input while scoring cancels it", [{ type: "reviewStarted", mode: "quick" }, typed()], "idle"],
    ["send keeps the score it was sent with", [{ type: "reviewDone", mode: "quick", scored: true }, { type: "sent" }], "scored"],
    ["a deep review never touches the score", [{ type: "reviewStarted", mode: "deep" }, { type: "reviewDone", mode: "deep" }], "idle"],
  ])("%s", (_name, events, score) => {
    expect(run(events).score).toBe(score);
  });
});

describe("review and rewrite states", () => {
  const reviewed = run([{ type: "reviewStarted", mode: "deep" }, { type: "reviewDone", mode: "deep" }]);

  it("runs a deep review, then a rewrite", () => {
    expect(reviewed.deep).toBe("done");
    expect(run([{ type: "rewriteStarted" }], reviewed).rewrite).toBe("writing");
    expect(run([{ type: "rewriteStarted" }, { type: "rewriteDone" }], reviewed).rewrite).toBe("ready");
    expect(run([{ type: "rewriteStarted" }, { type: "rewriteFailed" }], reviewed).rewrite).toBe("error");
  });

  it("a new deep review drops the old rewrite", () => {
    const ready = run([{ type: "rewriteStarted" }, { type: "rewriteDone" }], reviewed);
    expect(run([{ type: "reviewStarted", mode: "deep" }], ready)).toMatchObject({ deep: "running", rewrite: "idle" });
  });

  it("a changed draft keeps the deep review and the rewrite, running or finished (#99)", () => {
    const ready = run([{ type: "rewriteStarted" }, { type: "rewriteDone" }], reviewed);
    expect(run([typed()], ready)).toMatchObject({ deep: "done", rewrite: "ready" });
    expect(run([{ type: "reviewStarted", mode: "deep" }, typed()])).toMatchObject({ deep: "running" });
    expect(run([{ type: "rewriteStarted" }, typed()], reviewed)).toMatchObject({ rewrite: "writing" });
  });

  it("input still cancels a running quick review and resets its result when the text changed", () => {
    const same: PanelEvent = { type: "input", changed: false, fresh: false, hasScore: false };
    expect(run([{ type: "reviewStarted", mode: "quick" }, same], reviewed)).toMatchObject({ quick: "idle", score: "idle", deep: "done" });
    expect(run([{ type: "reviewStarted", mode: "quick" }, { type: "reviewDone", mode: "quick", scored: true }, typed()])).toMatchObject({ quick: "idle" });
  });

  it("cancelling a rewrite keeps the deep result", () => {
    expect(run([{ type: "rewriteStarted" }, { type: "reviewCancelled", mode: "deep" }], reviewed)).toMatchObject({ deep: "done", rewrite: "idle" });
  });

  it("a stray cancel changes nothing", () => {
    expect(transition(reviewed, { type: "reviewCancelled", mode: "quick" })).toBe(reviewed);
    expect(transition(reviewed, { type: "reviewCancelled", mode: "deep" })).toBe(reviewed);
  });

  it("send leaves the review and rewrite states as they are (#92)", () => {
    const running = run([{ type: "rewriteStarted" }, { type: "rewriteDone" }], reviewed);
    expect(run([{ type: "sent" }], running)).toBe(running);
  });
});
