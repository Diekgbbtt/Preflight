/**
 * Message contract between the panel host (`panel.ts`) and its webview (`media/panel.js`).
 * No `vscode` import, so tests and the webview's JSDoc can use it.
 *
 * Inbound messages cross a trust boundary: the host passes every one through
 * `parseWebviewMessage` and ignores what it rejects. Outbound messages are
 * typed at compile time only.
 *
 * Bump `PROTOCOL_VERSION` on any breaking change, and change the copy in
 * `media/panel.js` with it (a test checks they match).
 */
import { ACTION_LABELS, type DeepView, type FeedbackAction, type FeedbackErrorCode, type LayeredScoreReport, type ModelUsage, type ReviewIssue, type RuleReport } from "@prompt-preflight/core";

export const PROTOCOL_VERSION = 2;

export type ReviewMode = "quick" | "deep";
export type SendTarget = "terminal" | "clipboard";

/** Score display state. Defined by `panelState.ts`. */
export type ScoreState = "idle" | "scoring" | "scored" | "stale" | "error";

// ---- webview -> host

export type WebviewMessage =
  | { type: "ready"; version: number }
  | { type: "input"; text: string }
  | { type: "enhance" }
  | { type: "deepReview" }
  | { type: "improve" }
  | { type: "useImproved" }
  | { type: "send" }
  | { type: "copy" }
  /** The panel's error button: runs the error's one action. */
  | { type: "feedbackAction"; action: FeedbackAction }
  /** Answers to deep-review questions (#15). Entries are checked by `parseAnswersMessage` against the open questions. */
  | { type: "answers"; draftId: string; answers: unknown[] }
  /** Ask the host for one recorded question's options, so the amend card can reopen them (#98). Options are lazy-loaded. */
  | { type: "amendOptions"; draftId: string; questionId: string }
  /** The amended choice for one recorded question (#98). Content is checked by `parseAmendMessage` against the recorded questions. */
  | { type: "amendAnswer"; draftId: string; questionId: string; text?: unknown; option?: unknown; skip?: unknown }
  /** Remove one recorded answer; the question becomes open again (#98). */
  | { type: "deleteAnswer"; draftId: string; questionId: string }
  /** Start a fresh placeholder task (#92). */
  | { type: "newTask" }
  /** Resume a past task from the catalog (#92). */
  | { type: "openTask"; taskId: string }
  /** Delete one past task with everything it holds (#92). */
  | { type: "deleteTask"; taskId: string }
  /** Rename a task's displayed key in place; the task id never changes (#92). */
  | { type: "renameTask"; taskId: string; title: string };

export type WebviewMessageType = WebviewMessage["type"];

/** Messages that carry nothing but their type. */
const BARE: ReadonlySet<string> = new Set<WebviewMessageType>(["enhance", "deepReview", "improve", "useImproved", "send", "copy", "newTask"]);

/** Longest draft the host accepts. Far above any real prompt; stops a runaway message. */
export const MAX_INPUT_CHARS = 200_000;

export type ParseResult =
  | { ok: true; message: WebviewMessage }
  /** `reason` is safe to log: it never contains prompt text. */
  | { ok: false; reason: string };

/** Validates one inbound message. Unknown extra fields are ignored. */
export function parseWebviewMessage(value: unknown): ParseResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, reason: "not-an-object" };
  const m = value as Record<string, unknown>;
  if (typeof m.type !== "string") return { ok: false, reason: "missing-type" };
  if (BARE.has(m.type)) return { ok: true, message: { type: m.type } as WebviewMessage };
  switch (m.type) {
    case "ready":
      if (m.version !== PROTOCOL_VERSION) return { ok: false, reason: "version-mismatch" };
      return { ok: true, message: { type: "ready", version: PROTOCOL_VERSION } };
    case "input":
      if (typeof m.text !== "string") return { ok: false, reason: "input.text-not-string" };
      if (m.text.length > MAX_INPUT_CHARS) return { ok: false, reason: "input.text-too-long" };
      return { ok: true, message: { type: "input", text: m.text } };
    case "feedbackAction":
      if (typeof m.action !== "string" || !Object.hasOwn(ACTION_LABELS, m.action)) return { ok: false, reason: "feedbackAction.unknown-action" };
      return { ok: true, message: { type: "feedbackAction", action: m.action as FeedbackAction } };
    case "answers":
      if (typeof m.draftId !== "string") return { ok: false, reason: "answers.draftId-not-string" };
      if (!Array.isArray(m.answers)) return { ok: false, reason: "answers.answers-not-array" };
      return { ok: true, message: { type: "answers", draftId: m.draftId, answers: m.answers } };
    case "amendOptions":
      if (typeof m.draftId !== "string") return { ok: false, reason: "amendOptions.draftId-not-string" };
      if (typeof m.questionId !== "string") return { ok: false, reason: "amendOptions.questionId-not-string" };
      return { ok: true, message: { type: "amendOptions", draftId: m.draftId, questionId: m.questionId } };
    case "amendAnswer":
      if (typeof m.draftId !== "string") return { ok: false, reason: "amendAnswer.draftId-not-string" };
      if (typeof m.questionId !== "string") return { ok: false, reason: "amendAnswer.questionId-not-string" };
      return { ok: true, message: { type: "amendAnswer", draftId: m.draftId, questionId: m.questionId,
        ...(m.text !== undefined ? { text: m.text } : {}),
        ...(m.option !== undefined ? { option: m.option } : {}),
        ...(m.skip !== undefined ? { skip: m.skip } : {}) } };
    case "deleteAnswer":
      if (typeof m.draftId !== "string") return { ok: false, reason: "deleteAnswer.draftId-not-string" };
      if (typeof m.questionId !== "string") return { ok: false, reason: "deleteAnswer.questionId-not-string" };
      return { ok: true, message: { type: "deleteAnswer", draftId: m.draftId, questionId: m.questionId } };
    case "openTask":
      if (typeof m.taskId !== "string") return { ok: false, reason: "openTask.taskId-not-string" };
      return { ok: true, message: { type: "openTask", taskId: m.taskId } };
    case "deleteTask":
      if (typeof m.taskId !== "string") return { ok: false, reason: "deleteTask.taskId-not-string" };
      return { ok: true, message: { type: "deleteTask", taskId: m.taskId } };
    case "renameTask":
      if (typeof m.taskId !== "string") return { ok: false, reason: "renameTask.taskId-not-string" };
      if (typeof m.title !== "string") return { ok: false, reason: "renameTask.title-not-string" };
      return { ok: true, message: { type: "renameTask", taskId: m.taskId, title: m.title } };
    default:
      return { ok: false, reason: "unknown-type" };
  }
}

// ---- host -> webview

export interface PresentedFeedback {
  findings: RuleReport["findings"];
  issues: ReviewIssue[];
  questions: string[];
}

/** A review as the webview shows it. Deep questions are flattened to their text. */
export interface ReviewView {
  issues: ReviewIssue[];
  questions: string[];
  usage?: ModelUsage;
  assumptions?: string[];
}

export type HostMessage =
  | { type: "setText"; text: string }
  | { type: "sendTarget"; target: SendTarget }
  /** `feedback` is null while typing; it arrives after the pause. */
  | { type: "analysis"; text: string; analysis: RuleReport; feedback: PresentedFeedback | null }
  | { type: "score"; text: string; state: ScoreState; score: LayeredScoreReport | null }
  | { type: "reviewing"; mode: ReviewMode; text: string }
  | { type: "review"; mode: ReviewMode; text: string; review: ReviewView }
  | { type: "review"; mode: ReviewMode; text: string; error: string; code?: FeedbackErrorCode; action?: FeedbackAction; actionLabel?: string }
  /** The deep review (C5 view) made for `text`, re-posted on `ready`. */
  | { type: "deepView"; text: string; draftId: string; view: DeepView; usage?: ModelUsage }
  /** One recorded question with its lazy-loaded options, for the amend card in the history (#98). */
  | { type: "amendCard"; draftId: string; questionId: string; question: string; why: string; options: string[]; optionsFrom?: "workspace"; answer?: { text: string; option?: number }; skipped: boolean }
  /** `reason` comes from `parseAmendMessage`, or "stale", "busy", "error", "unknown-or-open-id". */
  | { type: "amendRejected"; draftId: string; questionId: string; reason: string }
  /** `reason` comes from `parseAnswersMessage`, or "stale". */
  | { type: "answersRejected"; draftId: string; reason: string }
  | { type: "reviewCancelled"; mode: ReviewMode }
  | { type: "rewriting"; text: string }
  | { type: "rewriteError"; text: string; error: string; action?: FeedbackAction; actionLabel?: string }
  | { type: "improved"; text: string; improved: string }
  | { type: "sending"; busy: boolean }
  | { type: "copied" }
  | { type: "taskTitle"; title: string | null }
  | { type: "sent"; target: SendTarget; agent?: string }
  /** #82: the terminal send failed closed before spawning; the panel renders the message and action. */
  | { type: "sendFailed"; message: string; action: FeedbackAction; actionLabel: string }
  /** The workspace's tasks, newest first; `current` is the working task or null for the placeholder (#92). */
  | { type: "taskCatalog"; tasks: Array<{ taskId: string; title: string; updatedAt: number }>; current: string | null }
  /** The panel switched tasks: drop the previous task's review, Q&A and rewrite views (#92). */
  | { type: "taskSwitched" };

export type HostMessageType = HostMessage["type"];

