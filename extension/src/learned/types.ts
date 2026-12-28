import type { LearnedDraftMap, LeafEvidenceRow } from "@prompt-preflight/core";

/** Full workbench-shaped evaluation returned by the local quick-review worker. */
export interface LearnedQuickMap extends LearnedDraftMap {
  modelId: string;
  modelDtype: string;
  modelHash: string;
  leafEvidence: LeafEvidenceRow[];
  provider: { usage: null; latencyMs: number };
}

export type QuickEvaluationStatus = "delivered" | "stale_discarded" | "error";

/** One debug-log record for a finished quick-review evaluation. */
export interface QuickEvaluationLog {
  status: QuickEvaluationStatus;
  promptHash: string;
  latencyMs: number;
  error?: string;
  evaluation?: LearnedQuickMap;
}
