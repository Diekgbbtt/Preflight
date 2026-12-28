/**
 * Alternating old/new prompt end-to-end CLI samples. No draft or model reply is printed.
 * Cross-prompt design (QA 2026-12-22):
 * - Both variants run the same request assembly and CLI call; only the system prompt differs.
 * - The timed section contains no health probe and no warm-up; each variant warms up first.
 * - Each variant is parsed with its own reply contract: the baseline four-axis
 *   reply (target, action, scope, done) and the current layered reply.
 * - Latency medians over valid scored calls drive the cross-prompt comparison;
 *   medians over all successful calls stay next to them for diagnosis.
 */
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { analyzeRules, buildReviewRequest, claudeCliRunner, extractJson, layeredRejection, parseLayeredScore, type Config } from "../core/src";
const config: Config = { provider: "claude", model: "haiku", quickModel: "haiku", deepModel: "sonnet", thinkingEffort: "medium", claudePath: process.env.PREFLIGHT_BENCH_CLI ?? "claude" };
const profile = { provider: "claude" as const, model: "haiku", thinkingEffort: "medium" };
const prompt = "In src/greet.ts rename greet to welcome, change its callers only, and ensure npm test passes.";
const baselineRef = process.env.PREFLIGHT_BENCH_BASE ?? "776dd9ad1571687af9cd55564b588e277c4c2b3c";
const baselineSource = execFileSync("git", ["show", `${baselineRef}:core/src/review.ts`], { encoding: "utf8" });
const template = baselineSource.match(/(?:export )?const QUICK_SYSTEM = `([\s\S]*?)`;/)?.[1];
if (!template) throw new Error("Baseline QUICK_SYSTEM not found");
// The baseline commit carries its own flat rubric and reply schema; interpolate from it, not from the current core.
const baselineSchema = execFileSync("git", ["show", `${baselineRef}:core/src/schema.ts`], { encoding: "utf8" });
const baselineRubric = baselineSchema.match(/export const RUBRIC_TEXT = `([\s\S]*?)`;/)?.[1] ?? "";
const baselineReplySchema = baselineSchema.match(/export const QUICK_REPLY_SCHEMA = `([\s\S]*?)`;/)?.[1] ?? "";
const baseline = template.replace("${RUBRIC_TEXT}", baselineRubric).replace("${QUICK_REPLY_SCHEMA}", baselineReplySchema);

const rounds = Number(process.env.PREFLIGHT_BENCH_ROUNDS ?? 3) || 3;
const timeoutMs = Number(process.env.PREFLIGHT_BENCH_TIMEOUT_MS ?? 25000) || 25000;

type Variant = "before" | "after";
interface Sample {
  variant: Variant;
  latencyMs: number;
  ok: boolean;
  valid: boolean;
  rejection?: string;
  inputTokens?: number;
  outputTokens?: number;
}

/** The baseline reply contract: four dimensions 0-25 in steps of 5; any invalid dimension rejects the score. */
function parseBaselineScore(text: string): { score: number } | null {
  let raw: unknown;
  try {
    raw = extractJson(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const dims = (raw as { dimensions?: unknown }).dimensions;
  if (!dims || typeof dims !== "object" || Array.isArray(dims)) return null;
  const d = dims as Record<string, unknown>;
  let score = 0;
  for (const key of ["target", "action", "scope", "done"] as const) {
    const v = d[key];
    if (typeof v !== "number" || !Number.isFinite(v) || !Number.isInteger(v) || v % 5 !== 0 || v < 0 || v > 25) return null;
    score += v;
  }
  return { score };
}

async function sample(variant: Variant): Promise<Sample> {
  const start = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const request = buildReviewRequest(prompt, profile.model, { analysis: analyzeRules(prompt) });
    if (variant === "before") request.system = baseline;
    const response = await claudeCliRunner(config.claudePath, process.cwd(), profile.thinkingEffort)(request, ctrl.signal);
    const usage = { inputTokens: response.inputTokens, outputTokens: response.outputTokens };
    if (variant === "before") {
      const parsed = parseBaselineScore(response.text);
      return {
        variant, latencyMs: Math.round(performance.now() - start), ok: true, valid: !!parsed,
        ...(parsed ? {} : { rejection: "baseline-reply-invalid" }), ...usage,
      };
    }
    const parsed = parseLayeredScore(response.text, prompt, { ...profile, scoredAt: new Date().toISOString() });
    if (!parsed) {
      const rej = layeredRejection(response.text);
      const rejection = rej
        ? rej.kind === "malformed" ? "malformed" : `cross-check:${rej.top}:${rej.reported}:${rej.derived}`
        : "no-score";
      return { variant, latencyMs: Math.round(performance.now() - start), ok: true, valid: false, rejection, ...usage };
    }
    return { variant, latencyMs: Math.round(performance.now() - start), ok: true, valid: true, ...usage };
  } catch {
    return { variant, latencyMs: Math.round(performance.now() - start), ok: false, valid: false, rejection: "cli-error" };
  } finally {
    clearTimeout(timer);
  }
}

// One unrecorded warm-up per variant removes cold-start bias and is never timed in the comparison.
for (const variant of ["before", "after"] as const) await sample(variant);

const samples: Sample[] = [];
for (let round = 0; round < rounds; round++) {
  for (const variant of ["before", "after"] as const) {
    const s = await sample(variant);
    samples.push(s);
    console.log(JSON.stringify(s));
  }
}

const median = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
};
const p90 = (xs: number[]) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] ?? null;
};
const pick = (variant: Variant, predicate: (s: Sample) => boolean): number[] =>
  samples.filter((s) => s.variant === variant && predicate(s)).map((s) => s.latencyMs);
const okBefore = pick("before", (s) => s.ok);
const okAfter = pick("after", (s) => s.ok);
const validBefore = pick("before", (s) => s.valid);
const validAfter = pick("after", (s) => s.valid);
const count = (variant: Variant, predicate: (s: Sample) => boolean): number =>
  samples.filter((s) => s.variant === variant && predicate(s)).length;
const afterValidMedianMs = median(validAfter);
const afterValidP90Ms = p90(validAfter);
const result = {
  baselineRef,
  measuredAt: new Date().toISOString(),
  model: profile.model,
  thinkingEffort: profile.thinkingEffort,
  rounds,
  warmupCalls: 2,
  samples,
  beforeMedianMs: median(okBefore),
  afterMedianMs: median(okAfter),
  beforeValidMedianMs: median(validBefore),
  afterValidMedianMs,
  validity: {
    before: `${count("before", (s) => s.valid)}/${rounds}`,
    after: `${count("after", (s) => s.valid)}/${rounds}`,
  },
  guardrail: {
    medianAtMostMs: 20000,
    p90AtMostMs: 30000,
    afterValidMedianMs,
    afterValidP90Ms,
    pass: afterValidMedianMs !== null && afterValidMedianMs <= 20000 && afterValidP90Ms !== null && afterValidP90Ms <= 30000,
  },
};
await writeFile(process.env.PREFLIGHT_BENCH_OUTPUT ?? "/tmp/preflight-quick-benchmark.json", JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({
  beforeValidMedianMs: result.beforeValidMedianMs, afterValidMedianMs: result.afterValidMedianMs,
  beforeMedianMs: result.beforeMedianMs, afterMedianMs: result.afterMedianMs, validity: result.validity, guardrail: result.guardrail,
}));
