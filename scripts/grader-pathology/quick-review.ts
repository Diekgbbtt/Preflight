// QuickReviewService (#33 area): wraps the product's quick review path, reused unchanged.
// analyze() -> buildReviewRequest() -> Claude CLI -> parseLayeredScore(), exactly as the
// extension invokes them, so a grade here is a grade in the product. The service adds only
// repetition (k identical calls per draft state) and a per-axis median aggregation, because
// single pointwise scores are noisy (one to two step moves between identical runs are known).
// The five-slot Dims record carries the three tops plus the target and consequents details
// in the retired axes' diagnostic slots, exactly as the v3h profile did.

import {
  analyze, buildReviewRequest, createClaudeProvider, deriveTops, layeredRejection, parseLayeredScore, type ScoreMeta,
} from "../../core/src/index";

export const AXES = ["context", "changeReq", "target", "scope", "successCriterions"] as const;
export type Axis = (typeof AXES)[number];
export type Level = "vague" | "needs-work" | "clear";
export type Dims = Record<Axis, number>;

export type TopAxis = "context" | "changeReq" | "successCriterions";
export interface QuickScore {
  dims: Dims;
  total: number;
  level: Level;
  latencyMs: number;
  costUsd: number;
  /** Per-top absolute drift between the reported integer and the count-derived band; the attribute-accuracy proxy. */
  labelDiffs?: Record<TopAxis, number>;
  /** The cross-check outcome of the accepted reply: ok or flag. */
  crossCheck?: { status: "ok" | "flag"; top?: string; reported?: number; derived?: number };
}
export type QuickResult = QuickScore | { error: string };

export interface QuickReviewServiceDeps {
  model: string;
  projectNotes: string;
  fileExists: (ref: string, kind: string) => Promise<boolean>;
  /** Optional profile: custom system prompt, custom parser, effective score axes, level thresholds. */
  cfg?: {
    system?: string;
    parse?: (text: string) => { dims: Record<string, number>; total: number; level: Level } | { error: string };
    scoreAxes?: Axis[];
    clearAt?: number;
    needsWorkAt?: number;
  };
}

const levelRank: Record<Level, number> = { vague: 0, "needs-work": 1, clear: 2 };
export const levelOf = (total: number): Level => (total >= 80 ? "clear" : total >= 55 ? "needs-work" : "vague");
export const levelFor = (total: number, clearAt: number, needsWorkAt: number): Level =>
  total >= clearAt ? "clear" : total >= needsWorkAt ? "needs-work" : "vague";
export const levelDropped = (from: Level, to: Level): boolean => levelRank[to] < levelRank[from];

/** Median of an odd-sized sample of legal step values is always an observed value. */
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  return Number.isInteger(m) && m % 5 === 0 ? m : Math.round(m / 5) * 5;
};

export interface StateScore {
  perRun: QuickScore[];
  errors: string[];
  median: Dims;
  total: number;
  level: Level;
}

export class QuickReviewService {
  constructor(private readonly deps: QuickReviewServiceDeps) {}

  /** One product-path grade of one draft text. */
  async grade(draft: string): Promise<QuickResult> {
    const started = Date.now();
    const analysis = analyze(draft, { fileExists: this.deps.fileExists });
    let req = buildReviewRequest(draft, this.deps.model, { analysis, projectNotes: this.deps.projectNotes });
    if (this.deps.cfg?.system) req = { ...req, system: this.deps.cfg.system };
    const provider = createClaudeProvider({ provider: "claude", model: this.deps.model, thinkingEffort: "medium" }, { claudePath: "claude" });
    let text: string;
    let costUsd: number;
    try {
      const res = await provider.complete(req);
      text = res.text;
      costUsd = res.costUsd;
    } catch (e) {
      return { error: `model call failed: ${(e as Error).message}` };
    }
    if (this.deps.cfg?.parse) {
      const core = this.deps.cfg.parse(text);
      if ("error" in core) return { error: core.error };
      return { dims: core.dims as Dims, total: core.total, level: core.level, latencyMs: Date.now() - started, costUsd };
    }
    const meta: ScoreMeta = { provider: "claude", model: this.deps.model, thinkingEffort: "medium", scoredAt: new Date().toISOString() };
    const parsed = parseLayeredScore(text, draft, meta);
    if (!parsed) {
      // Distinguish a malformed reply from a cross-check rejection: the falsification gate reads the split.
      const rej = layeredRejection(text);
      return { error: rej ? (rej.kind === "malformed" ? "rejected:malformed" : `rejected:cross-check:${rej.top}:${rej.reported}:${rej.derived}`) : "unparsable" };
    }
    const derived = deriveTops(parsed.labels);
    return {
      dims: {
        context: parsed.dimensions.context,
        changeReq: parsed.dimensions.changeReq,
        target: parsed.details.target,
        scope: parsed.details.consequents,
        successCriterions: parsed.dimensions.successCriterions,
      } as Dims,
      total: parsed.score,
      level: parsed.level as Level,
      latencyMs: Date.now() - started,
      costUsd,
      labelDiffs: {
        context: Math.abs(parsed.dimensions.context - derived.context),
        changeReq: Math.abs(parsed.dimensions.changeReq - derived.changeReq),
        successCriterions: Math.abs(parsed.dimensions.successCriterions - derived.successCriterions),
      },
      crossCheck: parsed.crossCheck.status === "ok"
        ? { status: "ok" }
        : { status: "flag", top: parsed.crossCheck.top, reported: parsed.crossCheck.reported, derived: parsed.crossCheck.derived },
    };
  }

  /** Grade one draft state k times; per-axis medians drive all delta math. */
  async gradeState(draft: string, runs: number): Promise<StateScore> {
    if (runs < 3 || runs % 2 === 0) throw new Error("runs must be an odd number >= 3 so the median is an observed value");
    const perRun: QuickScore[] = [];
    const errors: string[] = [];
    for (let i = 0; i < runs; i++) {
      const r = await this.grade(draft);
      if ("error" in r) errors.push(r.error);
      else perRun.push(r);
    }
    if (!perRun.length) throw new Error(`no valid quick scores: ${errors.join("; ") || "unknown"}`);
    const med = {} as Dims;
    for (const a of AXES) med[a] = median(perRun.map((r) => r.dims[a]));
    const scoreAxes = this.deps.cfg?.scoreAxes ?? AXES;
    const total = scoreAxes.reduce((s, a) => s + med[a], 0);
    return { perRun, errors, median: med, total, level: levelFor(total, this.deps.cfg?.clearAt ?? 80, this.deps.cfg?.needsWorkAt ?? 55) };
  }
}
