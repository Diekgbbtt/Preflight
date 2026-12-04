/**
 * Panel state machine (#43). Pure: no `vscode`, no I/O, no timers.
 * The host owns one `PanelState`, feeds it `PanelEvent`s and derives the
 * `score` message from it, so the score state has a single source.
 *
 * Every phase describes the current draft text. Any input cancels running
 * work and the rewrite; a changed draft also resets finished results.
 */
import type { ReviewMode, ScoreState } from "./protocol";

export type ReviewPhase = "idle" | "running" | "done" | "error";
export type RewritePhase = "idle" | "writing" | "ready" | "error";

export interface PanelState {
  score: ScoreState;
  quick: ReviewPhase;
  deep: ReviewPhase;
  rewrite: RewritePhase;
}

export type PanelEvent =
  /** `fresh`: the held score matches the draft; `hasScore`: a score exists for an earlier draft. */
  | { type: "input"; changed: boolean; fresh: boolean; hasScore: boolean }
  | { type: "reviewStarted"; mode: ReviewMode }
  /** `scored`: the quick review produced a usable score. Ignored for deep. */
  | { type: "reviewDone"; mode: ReviewMode; scored?: boolean }
  | { type: "reviewFailed"; mode: ReviewMode }
  | { type: "reviewCancelled"; mode: ReviewMode }
  | { type: "rewriteStarted" }
  | { type: "rewriteDone" }
  | { type: "rewriteFailed" }
  /** The draft was handed off; everything about it is cleared. */
  | { type: "sent" };

export const INITIAL_STATE: PanelState = Object.freeze({ score: "idle", quick: "idle", deep: "idle", rewrite: "idle" });

export function transition(s: PanelState, e: PanelEvent): PanelState {
  switch (e.type) {
    case "input": {
      // Any input cancels running work and drops the rewrite, as the host does.
      const keep = (p: ReviewPhase): ReviewPhase => (e.changed || p === "running" ? "idle" : p);
      return { score: e.fresh ? "scored" : e.hasScore ? "stale" : "idle", quick: keep(s.quick), deep: keep(s.deep), rewrite: "idle" };
    }
    case "reviewStarted":
      return e.mode === "quick"
        ? { ...s, quick: "running", score: "scoring" }
        : { ...s, deep: "running", rewrite: "idle" };
    case "reviewDone":
      return e.mode === "quick"
        ? { ...s, quick: "done", score: e.scored ? "scored" : "error" }
        : { ...s, deep: "done" };
    case "reviewFailed":
      return e.mode === "quick" ? { ...s, quick: "error", score: "error" } : { ...s, deep: "error" };
    case "reviewCancelled":
      if (e.mode === "quick") {
        if (s.quick !== "running") return s;
        return { ...s, quick: "idle", score: s.score === "scoring" ? "idle" : s.score };
      }
      if (s.deep !== "running" && s.rewrite !== "writing") return s;
      return { ...s, deep: s.deep === "running" ? "idle" : s.deep, rewrite: "idle" };
    case "rewriteStarted":
      return { ...s, rewrite: "writing" };
    case "rewriteDone":
      return { ...s, rewrite: "ready" };
    case "rewriteFailed":
      return { ...s, rewrite: "error" };
    case "sent":
      return INITIAL_STATE;
  }
}
