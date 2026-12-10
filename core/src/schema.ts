import { createHash } from "node:crypto";
import type { Level, RubricDetailDimensions, RubricLabels, RubricTop, RubricTopDimensions } from "./types";
import type { ModelResponse, ReviewIssue } from "./review";
import { crossCheckTops, weightedTotal, type CrossCheckOutcome } from "./rubric";

/** Version of the shared review rubric. Bump when the anchors change. */
export const RUBRIC_VERSION = "v3";

/** Version of the existing deep review prompt prose. */
export const PROMPT_VERSION = "v1";

/** Quick reviewer guardrails/examples, independent of the numeric rubric. Bump when they change. */
export const QUICK_PROMPT_VERSION = "v4";

/** Version of the separate improved-prompt prose. Bump when that prose changes. */
export const IMPROVE_PROMPT_VERSION = "v3";

/** Layered quick review reply shape: three tops, six details, the judged attribute labels, then the shared fields. */
export const LAYERED_REPLY_SCHEMA = `{"dimensions":{"context":0-20,"changeReq":0-20,"successCriterions":0-20},"detail":{"systemContext":0-20,"taskContext":0-20,"functional":0-20,"nonFunctional":0-20,"target":0-20,"consequents":0-20},"attributes":{"systemContext":["labels"],"taskContext":["labels"],"functional":["labels"],"nonFunctional":["labels"],"target":["labels"],"consequents":["labels"],"successCriterions":["labels"]},"confidence":0-1,"issues":[{"quote":"exact words from the prompt or empty","problem":"max 15 words","suggestion":"max 20 words"}],"questions":["max 20 short questions to the user"]}`;

/** Deep review reply shape. Deep review never scores and never writes the improved prompt. */
export const DEEP_REPLY_SCHEMA = `{"issues":[{"quote":"exact words from the prompt or empty","problem":"what is missing and why it matters","suggestion":"how to fix it"}],"questions":[{"question":"...","why":"why the agent needs it","options":["max 3 choices"]}],"assumptions":["..."],"ready":true|false}`;

/** Improved-prompt reply shape. Unknown details stay as [placeholders]. */
export const IMPROVE_REPLY_SCHEMA = `{"improvedPrompt":"..."}`;

// CLI structured output follows the same fields as the textual reply contracts.
const stringSchema = { type: "string" };
const arraySchema = (items: object) => ({ type: "array", items });
const objectSchema = (properties: Record<string, object>) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const issueSchema = objectSchema({ quote: stringSchema, problem: stringSchema, suggestion: stringSchema });
const dimensionSchema = { type: "integer", enum: [0, 5, 10, 15, 20] };

const labelsSchema = objectSchema({
  systemContext: arraySchema(stringSchema),
  taskContext: arraySchema(stringSchema),
  functional: arraySchema(stringSchema),
  nonFunctional: arraySchema(stringSchema),
  target: arraySchema(stringSchema),
  consequents: arraySchema(stringSchema),
  successCriterions: arraySchema(stringSchema),
});
export const LAYERED_OUTPUT_SCHEMA = objectSchema({
  dimensions: objectSchema({ context: dimensionSchema, changeReq: dimensionSchema, successCriterions: dimensionSchema }),
  detail: objectSchema({
    systemContext: dimensionSchema,
    taskContext: dimensionSchema,
    functional: dimensionSchema,
    nonFunctional: dimensionSchema,
    target: dimensionSchema,
    consequents: dimensionSchema,
  }),
  attributes: labelsSchema,
  confidence: { type: "number" },
  issues: arraySchema(issueSchema),
  questions: arraySchema(stringSchema),
});
export const DEEP_OUTPUT_SCHEMA = objectSchema({
  issues: arraySchema(issueSchema),
  questions: arraySchema(objectSchema({ question: stringSchema, why: stringSchema, options: arraySchema(stringSchema) })),
  assumptions: arraySchema(stringSchema),
  ready: { type: "boolean" },
});
export const IMPROVE_OUTPUT_SCHEMA = objectSchema({ improvedPrompt: stringSchema });

export function hashPrompt(text: string): string {
  return createHash("sha256").update(text.trim().replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

export function levelForScore(score: number): Level {
  return score >= 80 ? "clear" : score >= 55 ? "needs-work" : "vague";
}

/** The caller-supplied part of a score report: everything except the parsed score itself. */
export interface ScoreMeta {
  provider: string;
  model: string;
  /** Provider-native effort value, passed through unchanged. */
  thinkingEffort: string;
  scoredAt: string;
}

export type ModelUsage = Pick<ModelResponse, "inputTokens" | "outputTokens" | "costUsd">;

export interface DeepQuestion {
  question: string;
  /** Why the agent needs this detail. Empty when the model omits it. */
  why: string;
  options: string[];
}

export interface DeepReview {
  issues: ReviewIssue[];
  questions: DeepQuestion[];
  assumptions: string[];
  /** True when no open decision remains for the user; absent when the model omitted it. */
  ready?: boolean;
  usage: ModelUsage;
  latency: number;
  promptVersion: string;
}

/** The separate rewrite the user requests after a deep review with questions. */
export interface ImprovedPrompt {
  text: string;
  usage: ModelUsage;
  latency: number;
  promptVersion: string;
}

/** Pull the first JSON object out of a model reply (tolerates ```json fences and stray text).
 * Lives here so schema.ts stays a leaf module: review.ts imports it, not the other way round. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in model reply");
  return JSON.parse(body.slice(start, end + 1));
}
function asObject(text: string): Record<string, unknown> | null {
  let raw: unknown;
  try {
    raw = extractJson(text);
  } catch {
    return null;
  }
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

/** The layered quick review report: three tops, six details, the judged labels, and the cross-check outcome. */
export interface LayeredScoreReport {
  dimensions: RubricTopDimensions;
  details: RubricDetailDimensions;
  labels: RubricLabels;
  /** 0-100, the 25/50/25 weighted total of the tops. Never clamped. */
  score: number;
  level: Level;
  provider: string;
  model: string;
  thinkingEffort: string;
  rubricVersion: string;
  promptHash: string;
  scoredAt: string;
  confidence?: number;
  crossCheck: CrossCheckOutcome;
  issues: ReviewIssue[];
  questions: string[];
}

/**
 * The rejection a layered reply earned, for the trace seam; null when the reply parses.
 * A malformed reply and a cross-check rejection are distinguishable events.
 */
export function layeredRejection(text: string):
  | { kind: "malformed" }
  | { kind: "cross-check"; top: RubricTop; reported: number; derived: number }
  | null {
  const raw = asObject(text);
  if (!raw) return { kind: "malformed" };
  const parsed = parseLayeredShape(raw);
  if (!parsed) return { kind: "malformed" };
  const crossCheck = crossCheckTops(parsed.dimensions, parseLabels(raw.attributes));
  return crossCheck.status === "reject" ? { kind: "cross-check", top: crossCheck.top, reported: crossCheck.reported, derived: crossCheck.derived } : null;
}

const TOP_KEYS = ["context", "changeReq", "successCriterions"] as const;
const DETAIL_KEYS = ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents"] as const;
const LABEL_KEYS = [...DETAIL_KEYS, "successCriterions"] as const;

function parseSteppedIntegers(raw: unknown, keys: readonly string[]): Record<string, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const key of keys) {
    const v = obj[key];
    if (typeof v !== "number" || !Number.isFinite(v) || !Number.isInteger(v) || v % 5 !== 0 || v < 0 || v > 20) return null;
    out[key] = v;
  }
  return out;
}

function parseLabels(raw: unknown): RubricLabels {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = {} as RubricLabels;
  for (const key of LABEL_KEYS) {
    const list = Array.isArray(obj[key]) ? obj[key] : [];
    out[key] = list.filter((item): item is string => typeof item === "string").map((item) => item.trim());
  }
  return out;
}

/**
 * Parses the layered quick review reply (rubric v3).
 * A top or detail integer out of shape rejects the whole score.
 * A reported top more than one step from its count-derived band rejects the
 * whole score; exactly one step flags it and keeps the score.
 */
/** The shape both layered readers share: tops and details in range, steps of 5, all present. */
function parseLayeredShape(raw: Record<string, unknown>): { dimensions: RubricTopDimensions; details: RubricDetailDimensions } | null {
  const tops = parseSteppedIntegers(raw.dimensions, TOP_KEYS);
  const details = parseSteppedIntegers(raw.detail, DETAIL_KEYS);
  if (!tops || !details) return null;
  return {
    dimensions: { context: tops.context, changeReq: tops.changeReq, successCriterions: tops.successCriterions },
    details: details as unknown as RubricDetailDimensions,
  };
}

export function parseLayeredScore(text: string, prompt: string, meta: ScoreMeta): LayeredScoreReport | null {
  const raw = asObject(text);
  if (!raw) return null;
  const shape = parseLayeredShape(raw);
  if (!shape) return null;
  const { dimensions, details } = shape;
  const labels = parseLabels(raw.attributes);
  const crossCheck = crossCheckTops(dimensions, labels);
  if (crossCheck.status === "reject") return null;
  const score = weightedTotal(dimensions);
  const report: LayeredScoreReport = {
    dimensions,
    details,
    labels,
    score,
    level: levelForScore(score),
    provider: meta.provider,
    model: meta.model,
    thinkingEffort: meta.thinkingEffort,
    rubricVersion: RUBRIC_VERSION,
    promptHash: hashPrompt(prompt),
    scoredAt: meta.scoredAt,
    crossCheck,
    issues: parseIssues(raw.issues, prompt),
    questions: parseStringList(raw.questions, MAX_QUESTIONS),
  };
  if (typeof raw!.confidence === "number" && Number.isFinite(raw!.confidence) && raw!.confidence >= 0 && raw!.confidence <= 1) {
    report.confidence = raw!.confidence;
  }
  return report;
}

const MAX_ISSUES = 20;
const MAX_DEEP_ISSUES = 3;
const MAX_QUESTIONS = 20;
const MAX_OPTIONS = 3;
/** Keep at most max issues with a non-empty problem. A quote survives only when it occurs in the prompt. */
function parseIssues(raw: unknown, prompt: string, max = MAX_ISSUES): ReviewIssue[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: ReviewIssue[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const i = item as Record<string, unknown>;
    const problem = i.problem == null ? "" : String(i.problem);
    if (!problem) continue;
    const suggestion = i.suggestion == null ? "" : String(i.suggestion);
    const quote = typeof i.quote === "string" ? i.quote : "";
    const at = quote ? prompt.indexOf(quote) : -1;
    out.push({
      quote: at >= 0 ? quote : undefined,
      range: at >= 0 ? { start: at, end: at + quote.length } : undefined,
      problem,
      suggestion,
    });
    if (out.length >= max) break;
  }
  return out;
}

/** Keep only strings, at most max. */
function parseStringList(raw: unknown, max: number): string[] {
  return (Array.isArray(raw) ? raw : []).filter((x): x is string => typeof x === "string").slice(0, max);
}

export function parseDeepReview(text: string, prompt: string, meta: { usage: ModelUsage; latency: number }): DeepReview {
  const raw = asObject(text);
  if (!raw) {
    return { issues: [], questions: [], assumptions: [], usage: meta.usage, latency: meta.latency, promptVersion: PROMPT_VERSION };
  }
  const questions: DeepQuestion[] = [];
  for (const item of Array.isArray(raw.questions) ? raw.questions : []) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const q = item as Record<string, unknown>;
    const question = typeof q.question === "string" ? q.question : "";
    if (!question) continue;
    const why = typeof q.why === "string" ? q.why : "";
    const options = parseStringList(q.options, MAX_OPTIONS);
    questions.push({ question, why, options });
    if (questions.length >= MAX_QUESTIONS) break;
  }
  return {
    issues: parseIssues(raw.issues, prompt, MAX_DEEP_ISSUES),
    questions,
    assumptions: parseStringList(raw.assumptions, Infinity),
    ...(typeof raw.ready === "boolean" ? { ready: raw.ready } : {}),
    usage: meta.usage,
    latency: meta.latency,
    promptVersion: PROMPT_VERSION,
  };
}

/** Parses the separate improved-prompt reply. A blank or malformed rewrite is null. */
export function parseImprovedPrompt(text: string, usage: ModelUsage, latency: number): ImprovedPrompt | null {
  const raw = asObject(text);
  if (!raw) return null;
  const improved = typeof raw.improvedPrompt === "string" ? raw.improvedPrompt.trim() : "";
  if (improved === "") return null;
  return { text: improved, usage, latency, promptVersion: IMPROVE_PROMPT_VERSION };
}
