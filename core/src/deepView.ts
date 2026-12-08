// What the panel shows for a deep review (#47): one pure view model, so the webview only renders.
import { OMIT_REASONS, PROVIDER_LOADS_FACT, promptFileFacts, sourceName, type DeepReviewRecord, type Question } from "./deepFeedback";
import { ACTION_LABELS, providerErrorMessage, type FeedbackAction, type FeedbackError } from "./errors";
import { openQuestions } from "./questions";
import type { Event } from "./repository";
import type { ReviewIssue } from "./review";
import type { ProviderId } from "./model";
import { hashPrompt } from "./schema";

/**
 * none: no review yet. running: a round is in progress. ready: the review matches the current draft.
 * stale: the draft changed since the review. error: the last round failed.
 */
export type DeepViewState = "none" | "running" | "ready" | "stale" | "error";

export interface ManifestRow {
  /** Plain name, e.g. "the referenced files" or "AGENTS.md (project instructions)". */
  label: string;
  tokens: number;
  status: "included" | "cut" | "left out";
  /** Why a source was left out, in plain words. */
  reason?: string;
  /** Extra facts, e.g. "1 referenced file was not found in the workspace". */
  facts: string[];
}

export interface QaItem {
  /** The question id, so a recorded answer can be amended or deleted from the history (#98). */
  id: string;
  question: string;
  /** The answer text, or undefined when the user skipped the question. */
  answer?: string;
  skipped: boolean;
}

export interface DeepView {
  state: DeepViewState;
  /** When the shown review was made (ISO 8601); the webview formats its age. */
  madeAt?: string;
  issues: ReviewIssue[];
  /** Open questions of the shown review only, so earlier rounds do not show up twice. */
  openQuestions: Array<{ id: string; question: string; why: string; options: string[]; optionsFrom?: "workspace" }>;
  assumptions: string[];
  /** Every answered or skipped question of the draft, oldest first. */
  qaHistory: QaItem[];
  /** "Session context"; null when there is no review. */
  manifest: { rows: ManifestRow[]; totalTokens: number; budget: number } | null;
  /** Answers and the rewrite are allowed for any review of the current draft, also after text edits (#99). */
  actionable: boolean;
  canImprove: boolean;
  /** Exactly one action for an error. */
  error?: { message: string; action: FeedbackAction; actionLabel: string };
}

function rowLabel(id: string): string {
  if (id.startsWith("instructions:")) return `${sourceName(id)} (project instructions)`;
  if (id.startsWith("docs:")) return `${sourceName(id)} (project description)`;
  return sourceName(id);
}

export function manifestRows(manifest: DeepReviewRecord["contextManifest"]): ManifestRow[] {
  const rows: ManifestRow[] = [];
  for (const s of manifest.sources) {
    const facts = s.source === "prompt-files" ? promptFileFacts(s.details ?? {}) : s.details?.providerLoads ? [PROVIDER_LOADS_FACT] : [];
    // #119: a row is shown only when it carries material, a stated omission, or facts.
    // An empty row says "left out" about nothing, so it hides. An omission reason
    // other than "empty" states something and stays.
    if (!s.included) {
      const reason = s.omittedReason ?? "empty";
      if (reason === "empty" && facts.length === 0) continue;
      rows.push({ label: rowLabel(s.source), tokens: 0, status: "left out", reason: OMIT_REASONS[reason], facts });
      continue;
    }
    if (s.tokens === 0 && facts.length === 0) continue;
    rows.push({ label: rowLabel(s.source), tokens: s.tokens, status: s.truncated ? "cut" : "included", facts });
  }
  return rows;
}

export interface DeepViewInput {
  /** The latest review of the draft, from loadDeepSession. */
  review: Event<DeepReviewRecord> | null;
  /** Latest state of every question of the draft, from loadDeepSession. */
  questions: Array<Event<Question>>;
  /** The draft text in the editor now. */
  draft: string;
  running?: boolean;
  error?: FeedbackError;
  /** Selects the provider-specific sentence for an error. */
  provider?: ProviderId;
}

export function deepReviewView(input: DeepViewInput): DeepView {
  const { review } = input;
  const stale = !!review && review.promptHash !== hashPrompt(input.draft);
  const state: DeepViewState = input.running ? "running" : input.error ? "error" : !review ? "none" : stale ? "stale" : "ready";
  // A review of an earlier text of the same draft stays usable (#99); only the draft id decides.
  const actionable = state === "ready" || state === "stale";

  const qaHistory: QaItem[] = input.questions
    .filter((q) => q.answer?.text.trim() || q.skippedAt)
    .map((q) => (q.answer?.text.trim()
      ? { id: q.id, question: q.question, answer: q.answer.text, skipped: false }
      : { id: q.id, question: q.question, skipped: true }));

  let error: DeepView["error"];
  if (state === "error" && input.error) {
    const { action } = input.error;
    error = { message: providerErrorMessage(input.error, input.provider), action, actionLabel: ACTION_LABELS[action] };
  }

  return {
    state,
    ...(review ? { madeAt: review.ts } : {}),
    issues: review?.issues ?? [],
    openQuestions: review
      ? openQuestions(input.questions.filter((q) => q.reviewId === review.id)).map((q) => ({ id: q.id, question: q.question, why: q.why, options: q.options, ...(q.optionsFrom ? { optionsFrom: q.optionsFrom } : {}) }))
      : [],
    assumptions: review?.assumptions ?? [],
    qaHistory,
    manifest: review ? { rows: manifestRows(review.contextManifest), totalTokens: review.contextManifest.totalTokens, budget: review.contextManifest.budget } : null,
    actionable,
    canImprove: actionable && !!review,
    ...(error ? { error } : {}),
  };
}
