import type { ContextManifest, DeepQuestion, ModelUsage, ReviewIssue, ReviewMode, RuleReport, ScoreReport, presentFeedback } from "@prompt-preflight/core";

export const PANEL_PROTOCOL_VERSION = 1;

type Action = "enhance" | "deepReview" | "improve" | "useImproved" | "send" | "copy";

export type FromWebview =
  | { type: "ready"; legacyText?: string }
  | { type: "input"; text: string }
  | { type: Action };

export type WebviewMessage = FromWebview & { version: typeof PANEL_PROTOCOL_VERSION };

export type ScoreState =
  | { state: "idle" | "scoring" | "stale" | "error"; score: null }
  | { state: "scored"; score: ScoreReport };

interface ReviewView {
  issues: ReviewIssue[];
  questions: string[];
  usage: ModelUsage;
}

export type ReviewState =
  | { state: "idle" | "stale" | "reviewing" }
  | { state: "reviewed"; review: ReviewView }
  | { state: "error"; error: string; code: string };

export type QuestionsState =
  | { state: "idle" }
  | { state: "open"; items: DeepQuestion[] };

export type ManifestState =
  | { state: "idle" }
  | { state: "available"; manifest: ContextManifest };

export interface PanelState {
  score: ScoreState;
  quick: ReviewState;
  deep: ReviewState;
  questions: QuestionsState;
  contextManifest: ManifestState;
}

export type ToWebview =
  | { type: "setText"; text: string }
  | { type: "analysis"; text: string; analysis: RuleReport; feedback: ReturnType<typeof presentFeedback> | null }
  | { type: "panelState"; text: string; panel: PanelState }
  | { type: "rewriting"; text: string }
  | { type: "rewriteError"; text: string; error: string }
  | { type: "improved"; text: string; improved: string }
  | { type: "sendTarget" | "sent"; target: "terminal" | "clipboard" }
  | { type: "sending"; busy: boolean }
  | { type: "copied" };

export type HostMessage = ToWebview & { version: typeof PANEL_PROTOCOL_VERSION };

export function parseWebviewMessage(value: unknown): FromWebview | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const message = value as Record<string, unknown>;
  if (message.version !== PANEL_PROTOCOL_VERSION) return;
  switch (message.type) {
    case "ready":
      if (message.legacyText === undefined || typeof message.legacyText === "string") {
        return { type: "ready", legacyText: message.legacyText };
      }
      break;
    case "input":
      if (typeof message.text === "string") return { type: "input", text: message.text };
      break;
    case "enhance":
    case "deepReview":
    case "improve":
    case "useImproved":
    case "send":
    case "copy":
      return { type: message.type };
  }
}

export function initialPanelState(): PanelState {
  return { score: { state: "idle", score: null }, quick: { state: "idle" }, deep: { state: "idle" },
    questions: { state: "idle" }, contextManifest: { state: "idle" } };
}

export function editPanelState(previous: PanelState, text: string): PanelState {
  const state = initialPanelState();
  if (!text.trim()) return state;
  if (previous.score.state !== "idle") state.score = { state: "stale", score: null };
  if (previous.quick.state !== "idle") state.quick = { state: "stale" };
  if (previous.deep.state !== "idle") state.deep = { state: "stale" };
  return state;
}

export function updateReview(state: PanelState, mode: ReviewMode, review: ReviewState): PanelState {
  return { ...state, [mode]: review,
    ...(mode === "deep" && review.state === "reviewing"
      ? { questions: { state: "idle" }, contextManifest: { state: "idle" } } : {}) };
}
