import { buildReviewRequest, type ModelRunner, type ReviewContext } from "./review";
import { layeredRejection, parseLayeredScore, type LayeredScoreReport, type ModelUsage, type ScoreMeta } from "./schema";
import type { ReviewIssue } from "./review";
import type { Clock } from "./repository";
import { deepFeedback, type DeepFeedbackDeps, type DeepFeedbackInput, type DeepFeedbackResult } from "./deepFeedback";

export interface QuickResult {
  /** Null when the reply was malformed or rejected by the count cross-check. */
  score: LayeredScoreReport | null;
  /** Why the reply earned no score; null when the score parsed. */
  rejection: { kind: "malformed" } | { kind: "cross-check"; top: string; reported: number; derived: number } | null;
  issues: ReviewIssue[];
  questions: string[];
  usage: ModelUsage;
  latencyMs: number;
}
/** The quick path is the sole score producer. Runner and clock are injected at the composition root. */
export class FeedbackService {
  constructor(private readonly clock: Clock) {}
  async quick(draft: string, run: ModelRunner, profile: Omit<ScoreMeta, "scoredAt">, context: ReviewContext = {}, signal?: AbortSignal): Promise<QuickResult> {
    const started = this.clock.now();
    const response = await run(buildReviewRequest(draft, profile.model, context), signal);
    if (signal?.aborted) throw Object.assign(new Error("cancelled"), { code: "cancelled" });
    const parsed = parseLayeredScore(response.text, draft, { ...profile, scoredAt: new Date(this.clock.now()).toISOString() });
    return {
      score: parsed,
      rejection: parsed ? null : layeredRejection(response.text),
      issues: parsed?.issues ?? [],
      questions: parsed?.questions ?? [],
      usage: { inputTokens: response.inputTokens, outputTokens: response.outputTokens, costUsd: response.costUsd },
      latencyMs: Math.max(0, this.clock.now() - started),
    };
  }
  /** Deep path (#46): C1 with this service's clock. Provider, repositories and sources come from the composition root. */
  async deep(input: DeepFeedbackInput, deps: Omit<DeepFeedbackDeps, "clock">, signal?: AbortSignal): Promise<DeepFeedbackResult> {
    return deepFeedback(input, { ...deps, clock: this.clock }, signal);
  }
}
