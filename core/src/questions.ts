// Answering deep-review questions (#15): build answer events and check the webview's answers message.
import type { Question } from "./deepFeedback";
import type { Event, EventInput } from "./repository";

export const MAX_ANSWER_CHARS = 2000;

/** Sent as the answer for a skipped question, so the next review does not ask it again. */
export const SKIPPED_ANSWER = "The user chose not to answer this.";

/**
 * The fixed sentence a model sees with an amended answer (#98). It names the
 * amendment of the earlier choice and states the authority of the newest one.
 */
export const AMENDMENT_NOTE =
  "The user amended an earlier answer to this question. This newest answer replaces the previous one and is the only one that counts.";

/** One checked answer: text is trimmed and filled from the option when the user typed nothing. */
export type AnswerInput = { id: string; text: string; option?: number } | { id: string; skip: true };

export type ParsedAnswers = { ok: true; answers: AnswerInput[] } | { ok: false; reason: string };

/** Neither answered nor skipped. In v1 an answered or skipped question stays closed. A blank answer counts as none, as in qaFrom. A deleted question is open again (#98); its delete event carries no answer and no skip. */
export function isOpen(question: Question): boolean {
  return !question.answer?.text.trim() && !question.skippedAt;
}

export function openQuestions<T extends Question>(questions: T[]): T[] {
  return questions.filter(isOpen);
}

/** A question whose latest event carries a real answer or a skip. Deleted and untouched ones are not recorded (#98). */
export function isRecorded(question: Question): boolean {
  return !!question.answer?.text.trim() || !!question.skippedAt;
}

export function recordedQuestions<T extends Event<Question>>(questions: T[]): T[] {
  return questions.filter(isRecorded);
}

/** The follow-up event for one question: same id, the answer or skippedAt set, everything else kept. */
export function answerEvent(question: Event<Question>, input: AnswerInput, nowIso: string): EventInput<Question> {
  const { schemaVersion: _v, seq: _s, answer: _a, skippedAt: _k, amendedAt: _m, deletedAt: _d, ...rest } = question;
  if ("skip" in input) return { ...rest, ts: nowIso, skippedAt: nowIso };
  return {
    ...rest,
    ts: nowIso,
    answer: { text: input.text, ...(input.option !== undefined ? { option: input.option } : {}), answeredAt: nowIso },
  };
}

/** The follow-up event that replaces a recorded answer (#98): same id, the new decision, marked as amended. */
export function amendAnswerEvent(question: Event<Question>, input: AnswerInput, nowIso: string): EventInput<Question> {
  return { ...answerEvent(question, input, nowIso), amendedAt: nowIso };
}

/** The follow-up event that removes a recorded answer (#98): same id, no decision left, so the question is open again. */
export function deleteAnswerEvent(question: Event<Question>, nowIso: string): EventInput<Question> {
  const { schemaVersion: _v, seq: _s, answer: _a, skippedAt: _k, amendedAt: _m, ...rest } = question;
  return { ...rest, ts: nowIso, deletedAt: nowIso };
}

/** The answer text with the amendment note appended when it replaced an earlier one (#98). */
export function withAmendmentNote(answer: string, amended: boolean): string {
  return amended ? `${answer}\n(${AMENDMENT_NOTE})` : answer;
}

/** The checked decision fields of one answer entry; the caller validates the id and finds the question. */
type AnswerFields = { skip?: unknown; text?: unknown; option?: unknown };
type FieldResult = { ok: true; input: AnswerInput } | { ok: false; reason: string };
function parseAnswerFields(entry: AnswerFields, id: string, question: Question): FieldResult {
  if (entry.skip !== undefined) {
    if (entry.skip !== true || entry.text !== undefined || entry.option !== undefined) return { ok: false, reason: "bad-skip" };
    return { ok: true, input: { id, skip: true } };
  }
  let option: number | undefined;
  if (entry.option !== undefined) {
    const o = entry.option;
    if (typeof o !== "number" || !Number.isInteger(o) || o < 0 || o >= question.options.length) return { ok: false, reason: "bad-option" };
    option = o;
  }
  if (entry.text !== undefined && typeof entry.text !== "string") return { ok: false, reason: "bad-text" };
  // Free text wins over the option; an option alone answers with its own text.
  const text = (typeof entry.text === "string" ? entry.text.trim() : "") || (option !== undefined ? question.options[option] : "");
  if (!text) return { ok: false, reason: "empty-answer" };
  if (text.length > MAX_ANSWER_CHARS) return { ok: false, reason: "text-too-long" };
  return { ok: true, input: { id, text, ...(option !== undefined ? { option } : {}) } };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Trust boundary for `{ type: "answers", draftId, answers }` from the webview.
 * All or nothing: one bad entry rejects the whole message, so nothing is saved halfway.
 * Reasons are short codes; they never contain answer or prompt text.
 */
export function parseAnswersMessage(raw: unknown, ctx: { draftId: string; open: Array<Event<Question>> }): ParsedAnswers {
  if (!isObject(raw)) return { ok: false, reason: "not-an-object" };
  if (raw.type !== "answers") return { ok: false, reason: "wrong-type" };
  if (raw.draftId !== ctx.draftId) return { ok: false, reason: "wrong-draft" };
  if (!Array.isArray(raw.answers) || raw.answers.length === 0) return { ok: false, reason: "no-answers" };
  if (raw.answers.length > ctx.open.length) return { ok: false, reason: "too-many" };

  const open = new Map(ctx.open.filter(isOpen).map((q) => [q.id, q]));
  const seen = new Set<string>();
  const answers: AnswerInput[] = [];
  for (const entry of raw.answers) {
    if (!isObject(entry) || typeof entry.id !== "string") return { ok: false, reason: "bad-entry" };
    const question = open.get(entry.id);
    if (!question) return { ok: false, reason: "unknown-or-closed-id" };
    if (seen.has(entry.id)) return { ok: false, reason: "duplicate-id" };
    seen.add(entry.id);
    const fields = parseAnswerFields(entry, entry.id, question);
    if (!fields.ok) return { ok: false, reason: fields.reason };
    answers.push(fields.input);
  }
  return { ok: true, answers };
}

export type ParsedAmend =
  | { ok: true; questionId: string; input: AnswerInput }
  | { ok: false; reason: string };

/**
 * Trust boundary for one `{ type: "amendAnswer", draftId, questionId, ... }` message (#98).
 * It replaces one recorded answer of any round, so the id must be recorded, not open.
 * Reasons are short codes; they never contain answer or prompt text.
 */
export function parseAmendMessage(raw: unknown, ctx: { draftId: string; recorded: Array<Event<Question>> }): ParsedAmend {
  if (!isObject(raw)) return { ok: false, reason: "not-an-object" };
  if (raw.type !== "amendAnswer") return { ok: false, reason: "wrong-type" };
  if (raw.draftId !== ctx.draftId) return { ok: false, reason: "wrong-draft" };
  if (typeof raw.questionId !== "string") return { ok: false, reason: "bad-question-id" };
  const question = ctx.recorded.find((q) => q.id === raw.questionId && isRecorded(q));
  if (!question) return { ok: false, reason: "unknown-or-open-id" };
  const fields = parseAnswerFields(raw, question.id, question);
  if (!fields.ok) return { ok: false, reason: fields.reason };
  return { ok: true, questionId: question.id, input: fields.input };
}
