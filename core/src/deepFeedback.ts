// Deep feedback contract (#46): ContextBundle in, persisted DeepReview out.
import { assemble, estimateTokens as defaultEstimate, type ContextManifest, type ContextSource, type ContextSourceEntry, type RedactResult } from "./context";
import {
  buildDeepPrompt,
  DEEP_PROMPT_VERSION,
  restoreMentions,
  type MissingLeafAttributeInput,
  type QuickScoreInput,
} from "./deepPrompt";
import { exceedsBudget, exceedsContext, mapError, type FeedbackError } from "./errors";
import type { ModelProvider } from "./model";
import type { Clock, Event, IdGenerator, Repository } from "./repository";
import { DEEP_OUTPUT_SCHEMA, extractJson, hashPrompt, parseDeepReview, type DeepReview } from "./schema";
import { SKIPPED_ANSWER, withAmendmentNote } from "./questions";
import { groundOptions, type GroundingSource } from "./groundedOptions";

/** One project instruction file, as #48's loader reports it. */
export interface InstructionFile {
  displayPath: string;
  relativePath: string;
  folder: string;
  bytes: number;
  tokens: number;
  included: boolean;
  truncated: boolean;
  redactions: number;
  /** "docs" for design and spec files (#18): their own block, same budget. Default "instructions". */
  kind?: "instructions" | "docs";
}

export interface InstructionBlock {
  text: string;
  files: InstructionFile[];
}

export interface InstructionLoaderConfig {
  instructionFileNames: string[];
  /** Design and spec files (#18 decision 4); opt-in. */
  designFileNames?: string[];
  /** includeCode is not "off", i.e. code-sharing consent was accepted. */
  shareCode: boolean;
}

/** Port implemented by #48 in the extension. */
export interface InstructionLoader {
  load(folders: string[], draft: string, config: InstructionLoaderConfig): Promise<InstructionBlock>;
}

/**
 * The derived session slice as the model saw it: the redacted, formatted fragment.
 * The full SessionSlice type lives in the extension; core stores only what was sent.
 */
export interface StoredSessionSlice {
  content: string;
  tokens: number;
  truncated: boolean;
}

/** reviews.jsonl payload. Envelope id = reviewId. */
export interface DeepReviewRecord extends DeepReview {
  draftId: string;
  /** hashPrompt() of the draft text this review was made for; a different current hash means stale. */
  promptHash: string;
  /** Agent session id, as in SendRecord; not a feedback-session id. */
  sessionId?: string;
  contextManifest: ContextManifest;
  sessionSlice?: StoredSessionSlice;
}

/** questions.jsonl payload. Envelope id = questionId. #15 owns the fields; this is the assumed minimum. */
export interface Question {
  draftId: string;
  sessionId?: string;
  reviewId: string;
  question: string;
  why: string;
  options: string[];
  /** "workspace" when Preflight replaced the model's options with real paths (#16). */
  optionsFrom?: "workspace";
  /** Set by a later event with the same id when the user answers. */
  answer?: { text: string; option?: number; answeredAt: string };
  /** Set by a later event with the same id when the user skips the question (#15). */
  skippedAt?: string;
  /** Set by a later event with the same id when the user amended the recorded answer (#98). */
  amendedAt?: string;
  /** Set by a later event with the same id when the user deleted the recorded answer; the question is open again (#98). */
  deletedAt?: string;
}

export interface DeepFeedbackDeps {
  provider: ModelProvider;
  model: string;
  clock: Clock;
  ids: IdGenerator;
  reviews: Repository<DeepReviewRecord>;
  questions: Repository<Question>;
  /** Context sources for this draft (#18: T0 and T1 only). */
  sources(draft: string): ContextSource[] | Promise<ContextSource[]>;
  redact(text: string): RedactResult;
  estimateTokens?: (text: string) => number;
  /** Absent until #48 lands; then the call is made only when the provider supports it. */
  instructions?: InstructionLoader;
  instructionConfig?: InstructionLoaderConfig;
  /** Workspace file names and definitions for grounded options of lookup questions (#16). Absent: the model's options stay. */
  grounding?: GroundingSource;
}

export interface DeepFeedbackInput {
  draftId: string;
  draft: string;
  /** Workspace folder URIs, in workspace order. */
  folders: string[];
  sessionId?: string;
  /** The latest fresh quick score, when the caller holds one; feeds the targeting chain. */
  quickScore?: QuickScoreInput;
  /** Ranked missing leaf attributes, with optional under-threshold draft sentences. */
  missingLeafAttributes?: ReadonlyArray<MissingLeafAttributeInput>;
}

export type DeepFeedbackResult = { ok: true; reviewId: string; review: DeepReviewRecord } | { ok: false; error: FeedbackError };

/** Session context fact for a provider that loads project instruction files on its own (#91). */
export const PROVIDER_LOADS_FACT = "the model provider may load them on its own";

const tooLarge = (): FeedbackError => mapError(new Error("context is too large"));

/** Latest event per question id, in the order the questions were first asked. */
function latestQuestions(events: Array<Event<Question>>): Array<Event<Question>> {
  const byId = new Map<string, Event<Question>>();
  for (const e of events) byId.set(e.id, e);
  return [...byId.values()];
}

/** Everything a deep review needs to continue a draft: the latest review and every question so far. */
export async function loadDeepSession(
  draftId: string,
  repos: { reviews: Repository<DeepReviewRecord>; questions: Repository<Question> },
): Promise<{ latest: Event<DeepReviewRecord> | null; questions: Array<Event<Question>> }> {
  const [reviews, questions] = await Promise.all([repos.reviews.byDraft(draftId), repos.questions.byDraft(draftId)]);
  return { latest: reviews.at(-1) ?? null, questions: latestQuestions(questions) };
}

/** Answered and skipped questions as Q&A for the assembler, oldest first. Untouched and deleted ones are not sent (#98). */
export function qaFrom(questions: Array<Event<Question>>): Array<{ question: string; answer: string }> {
  return questions.flatMap((q) =>
    q.deletedAt
      ? []
      : q.answer?.text.trim()
        ? [{ question: q.question, answer: withAmendmentNote(q.answer.text, !!q.amendedAt) }]
        : q.skippedAt
          ? [{ question: q.question, answer: withAmendmentNote(SKIPPED_ANSWER, !!q.amendedAt) }]
          : [],
  );
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** User-facing names for source ids; unknown ids (e.g. "instructions:AGENTS.md") show their last part. */
const SOURCE_NAMES: Record<string, string> = {
  draft: "your draft",
  "prompt-files": "the referenced files",
  "git-diff": "the git working directory",
  // Kept for reviews stored before #119: their manifests can still carry a symbols entry.
  symbols: "the code outline",
  diagnostics: "the editor diagnostics",
  "session-slice": "the agent session",
  "file-names": "the file list",
  "test-command": "the test command",
  qa: "earlier answers",
  instructions: "the project instruction files",
};
/** Plain name of a manifest source id; unknown ids (e.g. "instructions:AGENTS.md") show their last part. */
export const sourceName = (id: string) => SOURCE_NAMES[id] ?? id.split(":").at(-1)!;

/** Plain reason for an omitted source, shown in the session context view (#47). */
export const OMIT_REASONS: Record<"budget" | "excluded" | "unsupported" | "error" | "empty", string> = {
  budget: "the context budget was full",
  excluded: "the privacy settings exclude code",
  unsupported: "not available here",
  error: "could not be read",
  empty: "nothing to include",
};

/** Why referenced files are missing from the bundle, from the prompt-files manifest details. */
export function promptFileFacts(details: Record<string, string | number | boolean>): string[] {
  const n = (k: string) => (typeof details[k] === "number" ? (details[k] as number) : 0);
  const facts: string[] = [];
  if (n("missing")) facts.push(`${n("missing")} referenced ${plural(n("missing"), "file was", "files were")} not found in the workspace`);
  if (n("ambiguous")) facts.push(`${n("ambiguous")} referenced ${plural(n("ambiguous"), "file matches", "files match")} more than one workspace folder`);
  if (n("excluded")) facts.push(`${n("excluded")} referenced ${plural(n("excluded"), "file was", "files were")} left out by the privacy settings`);
  return facts;
}

/**
 * Manifest entries for the instruction files. When none were read, one "instructions" entry says why,
 * so the session context view shows it (#91): code sharing off, or a provider that loads them itself.
 */
function instructionEntries(files: InstructionFile[], skipped: boolean, supported: boolean): ContextSourceEntry[] {
  const none = { source: "instructions", chars: 0, tokens: 0, included: false, truncated: false, redactions: 0 };
  if (!supported) return [{ ...none, omittedReason: "unsupported", details: { providerLoads: true } }];
  if (skipped) return [{ ...none, omittedReason: "excluded" }];
  return files.map((f) => ({
    source: `${f.kind ?? "instructions"}:${f.displayPath}`,
    chars: f.included ? f.bytes : 0,
    tokens: f.included ? f.tokens : 0,
    included: f.included,
    truncated: f.truncated,
    ...(f.included ? {} : { omittedReason: "budget" as const }),
    redactions: f.redactions,
  }));
}

/**
 * Appends the review and one event per question; returns the new review id.
 * `grounded[i]` replaces the options of question i; the review record keeps the model's options.
 */
async function persist(review: DeepReviewRecord, input: DeepFeedbackInput, deps: DeepFeedbackDeps, grounded: string[][] = []): Promise<{ reviewId: string; review: DeepReviewRecord }> {
  const reviewId = deps.ids();
  const ts = new Date(deps.clock.now()).toISOString();
  await deps.reviews.append({ id: reviewId, ts, ...review });
  for (const [i, q] of review.questions.entries()) {
    const paths = grounded[i] ?? [];
    await deps.questions.append({
      id: deps.ids(),
      ts,
      draftId: input.draftId,
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      reviewId,
      question: q.question,
      why: q.why,
      options: paths.length ? paths : q.options,
      ...(paths.length ? { optionsFrom: "workspace" as const } : {}),
    });
  }
  return { reviewId, review };
}

export const EMPTY_DRAFT_QUESTION = { question: "What should the agent do?", why: "The draft is empty.", options: [] as string[] };

/** An empty draft needs no model: the only useful review is one question. Stored like any round. */
function emptyDraftReview(input: DeepFeedbackInput, budget: number): DeepReviewRecord {
  return {
    issues: [],
    questions: [EMPTY_DRAFT_QUESTION],
    assumptions: [],
    usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
    latency: 0,
    promptVersion: DEEP_PROMPT_VERSION,
    draftId: input.draftId,
    promptHash: hashPrompt(input.draft),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    contextManifest: { sources: [], totalTokens: 0, budget },
  };
}

/**
 * One deep round: load instructions, assemble the draft with every answered
 * question, check the budget, call the model once, parse, persist.
 */
export async function deepFeedback(input: DeepFeedbackInput, deps: DeepFeedbackDeps, signal?: AbortSignal): Promise<DeepFeedbackResult> {
  const caps = deps.provider.capabilities;
  const estimate = deps.estimateTokens ?? defaultEstimate;
  try {
    if (!input.draft.trim()) return { ok: true, ...(await persist(emptyDraftReview(input, caps.maxContextTokens), input, deps)) };
    const { questions } = await loadDeepSession(input.draftId, deps);

    let block: InstructionBlock = { text: "", files: [] };
    const instructionConfig = deps.instructionConfig ?? { instructionFileNames: [], shareCode: false };
    const instructionsSkipped = !!deps.instructions && caps.supportsInstructionFiles && !instructionConfig.shareCode;
    if (caps.supportsInstructionFiles && deps.instructions && instructionConfig.shareCode) {
      block = await deps.instructions.load(input.folders, input.draft, instructionConfig);
    }

    const bundle = await assemble({ draft: input.draft, qa: qaFrom(questions) }, await deps.sources(input.draft), {
      budget: caps.maxContextTokens,
      estimateTokens: estimate,
      redact: deps.redact,
      extraEntries: instructionEntries(block.files, instructionsSkipped, caps.supportsInstructionFiles),
      signal,
    });
    const prompt = buildDeepPrompt({
      bundle,
      ...(input.quickScore ? { quickScore: input.quickScore } : {}),
      ...(input.missingLeafAttributes ? { missingLeafAttributes: input.missingLeafAttributes } : {}),
    }, block.text);
    const promptTokens = bundle.manifest.totalTokens + estimate(prompt.system);
    if (exceedsBudget(bundle.manifest.totalTokens, bundle.manifest.budget) || exceedsContext(promptTokens, caps.maxContextTokens)) {
      return { ok: false, error: tooLarge() };
    }

    const started = deps.clock.now();
    const res = await deps.provider.complete({ system: prompt.system, user: prompt.user, model: deps.model, responseSchema: DEEP_OUTPUT_SCHEMA }, signal);
    const latency = Math.max(0, deps.clock.now() - started);
    const text = restoreMentions(res.text);
    const raw = extractJson(text) as { issues?: unknown; questions?: unknown } | null;
    if (!raw || !Array.isArray(raw.issues) || !Array.isArray(raw.questions)) throw new SyntaxError("Invalid deep review JSON");

    const parsed = parseDeepReview(text, input.draft, {
      usage: { inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: res.costUsd },
      latency,
    });
    const slice = bundle.fragments.find((f) => f.source === "session-slice");
    const review: DeepReviewRecord = {
      ...parsed,
      promptVersion: prompt.promptVersion,
      draftId: input.draftId,
      promptHash: hashPrompt(input.draft),
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      contextManifest: bundle.manifest,
      ...(slice ? { sessionSlice: { content: slice.content, tokens: slice.tokens, truncated: slice.provenance.truncated } } : {}),
    };
    // A cancelled review is neither grounded nor saved.
    const cancelled = () => Object.assign(new Error("cancelled"), { code: "cancelled" });
    if (signal?.aborted) throw cancelled();
    const grounding = deps.grounding;
    const grounded = grounding ? await Promise.all(review.questions.map((q) => groundOptions(q.question, grounding))) : [];
    if (signal?.aborted) throw cancelled();
    return { ok: true, ...(await persist(review, input, deps, grounded)) };
  } catch (err) {
    return { ok: false, error: mapError(err) };
  }
}
