// #123 Phase A: does a deep review that sees the ticket ask about its open details instead of excluded items?
// Replays the study's deep reviews (deep-v4, sonnet, medium effort) and runs a 2 x 2 per draft:
//   ticket absent / present  x  deep-v4 / deep-v5 candidate.
// With deep-v4 the ticket is an @-mentioned file (what a user can do today); with the candidate it is a <ticket> block.
// The candidate text lives only in this script: no contract change before the decision note.
// Study drafts are participant data, so --out must be outside the repository.
//
//   node scripts/run-ts.mjs scripts/eval-ticket-context.ts --study <Evaluation Results> --kit <preflight-study-kit> \
//     --out <dir> [--extra outside.json] [--runs 3] [--concurrency 4] [--only <regex>] [--dry-run]
//
// --extra: outside tickets and synthetic drafts (written by an isolated agent from the ticket alone):
//   {"tickets": {"<id>": "<text>"}, "drafts": [{"id": "...", "ticketId": "<id>", "draft": "..."}]}; other fields are ignored.

import { deepStrictEqual } from "node:assert";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  createClaudeProvider,
  deepFeedback,
  estimateTokens,
  hashPrompt,
  SCHEMA_VERSION,
  SOURCE_PRIORITIES,
  type ContextSource,
  type Event,
  type EventInput,
  type ModelProvider,
  type ModelRequest,
  type OmitReason,
  type Question,
  type Repository,
} from "../core/src/index";
import { buildPromptFilesResult } from "../extension/src/promptFiles";
import { EXCLUDE_GLOB, redact } from "../extension/src/privacy";
import edgeCases from "../core/test/fixtures/deep-edge-cases.json";

const { values: args } = parseArgs({
  options: {
    study: { type: "string" },
    kit: { type: "string" },
    out: { type: "string" },
    extra: { type: "string" },
    runs: { type: "string", default: "3" },
    concurrency: { type: "string", default: "4" },
    only: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});
if (!args.study || !args.kit || !args.out) throw new Error("--study, --kit and --out are required");
const repoRoot = process.cwd();
if (!existsSync(join(repoRoot, "core", "src", "deepPrompt.ts"))) throw new Error("run from the repository root");
const out = resolve(args.out);
if (!relative(repoRoot, out).startsWith("..")) throw new Error(`--out must be outside the repository: participant drafts never go into ${repoRoot}`);

// ---------- the deep-v5 candidate ----------

const DATA_LIST = "<manifest>, <workspace>, <session>, <qa>, <draft>";
const TICKET_RULES = `Ticket:
- <ticket>, when present, is the task the user was given, and <draft> is the user's prompt for it. Judge the draft against the ticket.
- A requirement in <ticket> that <draft> leaves out is an issue with an empty quote: problem names the requirement, suggestion says to add it. Put first the requirement the agent is most likely to get wrong.
- Draft text that asks for something <ticket> says to leave out, postpone or handle in another ticket is an issue: quote it, say that the ticket excludes it, and suggest removing it. Never ask a question about it.
- Ask only about what neither <ticket> nor <draft> settles. Never ask about anything <ticket> already answers.
- Without <ticket>, judge the draft alone.`;

/** Replaces exactly one occurrence, so a changed deep-v4 text fails loudly instead of yielding a half candidate. */
function replaceOnce(text: string, find: string, put: string): string {
  const at = text.indexOf(find);
  if (at < 0 || text.indexOf(find, at + 1) >= 0) throw new Error(`deep-v5 anchor not found exactly once: ${find.slice(0, 40)}`);
  return text.slice(0, at) + put + text.slice(at + find.length);
}

export function toV5(req: ModelRequest, ticket?: string): ModelRequest {
  let system = replaceOnce(req.system, DATA_LIST, `${DATA_LIST}, <ticket>`);
  system = replaceOnce(system, "\nEdge cases:", `\n${TICKET_RULES}\nEdge cases:`);
  let user = req.user;
  if (ticket) {
    user = replaceOnce(user, "\n</manifest>", `\nticket: ${estimateTokens(ticket)} tokens\n</manifest>`);
    const at = user.lastIndexOf("<draft>\n");
    user = `${user.slice(0, at)}<ticket>\n${ticket}\n</ticket>\n\n${user.slice(at)}`;
  }
  return { ...req, system, user };
}

// ---------- cases ----------

type Set = "study-review" | "study-first" | "synthetic" | "no-ticket";
interface Case {
  id: string;
  set: Set;
  ticketId?: string;
  draft: string;
  /** Question events as logged up to the review, so qaFrom rebuilds the study's <qa>. */
  questionEvents: Array<Event<Question>>;
  session?: string;
  notes?: string;
  /** Logged omitted sources, mirrored so the manifest reads as in the study. */
  omitted: Array<{ source: string; reason: OmitReason; details?: Record<string, string | number | boolean> }>;
  instructionText?: string;
  /** Logged token counts, for the replay check. */
  logged?: Record<string, number>;
}

const readJsonl = async <T>(file: string): Promise<T[]> =>
  existsSync(file) ? (await readFile(file, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as T) : [];

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows;
}

deepStrictEqual(parseCsv('a,"b,""c""\nd"\r\ne,'), [["a", 'b,"c"\nd'], ["e", ""]]);

/** The ticket as printed for participants, from "WEB-…" on (the study instructions above it are not the ticket). */
function ticketText(html: string): string {
  const text = html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/g, "")
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr)[^>]*>/g, "\n")
    .replace(/<li[^>]*>/g, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  const at = text.search(/WEB-\d+/);
  if (at < 0) throw new Error("ticket id not found in briefing");
  return text.slice(at);
}

/** The file-name notes the study workspace showed before any edit (workspace.ts notes() on a fresh "starting point" commit). */
async function kitNotes(dir: string): Promise<string> {
  const skip = new Set(EXCLUDE_GLOB.match(/\{(.+)\}/)![1].split(","));
  const files: string[] = [];
  const walk = async (rel: string) => {
    for (const e of await readdir(join(dir, rel), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!skip.has(e.name)) await walk(p);
      } else files.push(p);
    }
  };
  await walk("");
  // shortcut: a participant's later reviews also listed the files the agent had changed; their notes differ by a few tokens.
  const top = [...new Set(files.map((f) => f.split("/")[0].toLowerCase()))].sort().slice(0, 30);
  const recent = [...files].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, 8);
  return `Top-level entries: ${top.join(", ")}\nRecently changed files: ${recent.join(", ")}`;
}

interface LoggedReview {
  id: string;
  draftId: string;
  ts: string;
  promptHash: string;
  promptVersion: string;
  questions: Array<{ question: string }>;
  contextManifest: { sources: Array<{ source: string; tokens: number; included: boolean; omittedReason?: OmitReason; details?: Record<string, string | number | boolean> }> };
  sessionSlice?: { content: string };
}

async function studyCases(study: string, notes: Record<string, string>): Promise<{ cases: Case[]; problems: string[] }> {
  const cases: Case[] = [];
  const problems: string[] = [];
  const participants = (await readdir(study)).filter((d) => /^P\d+$/.test(d)).sort();
  for (const p of participants) {
    const logs = join(study, p, "preflight-logs");
    const tasks = await readJsonl<{ draftId: string; kind?: string; text?: string; folderUri?: string; ts: string }>(join(logs, "tasks.jsonl"));
    const reviews = await readJsonl<LoggedReview>(join(logs, "reviews.jsonl"));
    const questions = await readJsonl<Event<Question> & { ts: string }>(join(logs, "questions.jsonl"));
    const taskOf = new Map<string, string>();
    for (const t of tasks) {
      const m = t.folderUri && /-([AB])(?:-|$|\/)/.exec(decodeURIComponent(t.folderUri));
      if (m) taskOf.set(t.draftId, m[1]);
    }
    reviews.forEach((r, i) => {
      const id = `${p}-r${i + 1}`;
      const task = taskOf.get(r.draftId);
      const draft = tasks.filter((t) => t.draftId === r.draftId && typeof t.text === "string" && hashPrompt(t.text) === r.promptHash).at(-1)?.text;
      if (!task) return void problems.push(`${id}: task not found for draft ${r.draftId}`);
      if (draft === undefined) return void problems.push(`${id}: no logged draft text matches the review's hash`);
      const src = Object.fromEntries(r.contextManifest.sources.map((s) => [s.source, s]));
      cases.push({
        id: `${p}-${task}-r${i + 1}`,
        set: "study-review",
        ticketId: task === "A" ? "WEB-482" : "WEB-517",
        draft,
        questionEvents: questions.filter((q) => q.draftId === r.draftId && q.ts < r.ts),
        session: r.sessionSlice?.content,
        notes: notes[task],
        omitted: r.contextManifest.sources
          .filter((s) => !s.included && !["draft", "qa", "session-slice", "file-names"].includes(s.source))
          .map((s) => ({ source: s.source, reason: s.omittedReason ?? "empty", details: s.details })),
        logged: {
          draft: src.draft?.tokens ?? 0,
          qa: src.qa?.tokens ?? 0,
          "session-slice": src["session-slice"]?.included ? src["session-slice"].tokens : 0,
          "file-names": src["file-names"]?.included ? src["file-names"].tokens : 0,
          questions: r.questions.length,
        },
      });
    });
  }

  // The baseline tasks' first messages: drafts written without Preflight, never reviewed.
  const dir = join(study, "blind-rating", "export");
  const [header, ...rows] = parseCsv((await readFile(join(dir, "first-messages.csv"), "utf8")).replace(/^﻿/, ""));
  const key = parseCsv(await readFile(join(dir, "KEY-DO-NOT-SHARE.csv"), "utf8"));
  const who = new Map(key.slice(1).map((k) => [k[0], { participant: k[1], task: k[2], condition: k[3] }]));
  const col = (name: string) => header.indexOf(name);
  for (const row of rows.filter((r) => r.length > 1)) {
    const k = who.get(row[col("code")]);
    if (!k) problems.push(`first message ${row[col("code")]}: not in the key`);
    if (!k || k.condition !== "baseline") continue;
    cases.push({
      id: `${k.participant}-${k.task}-first`,
      set: "study-first",
      ticketId: k.task === "A" ? "WEB-482" : "WEB-517",
      draft: row[col("text")],
      questionEvents: [],
      notes: notes[k.task],
      omitted: ["prompt-files", "git-diff", "diagnostics", "symbols"].map((source) => ({ source, reason: "empty" as const })),
    });
  }
  return { cases, problems };
}

function noTicketCases(): Case[] {
  type Edge = { id: string; draft: string; instructionText?: string };
  const drafts: Edge[] = [
    { id: "vague", draft: "fix the review, it is broken sometimes" },
    { id: "clear", draft: 'In @core/src/patterns.ts add "tackle" to VAGUE_VERBS, add one line that must be flagged and one that must pass to core/test/corpus.jsonl, and npm test must pass.' },
    ...(edgeCases as Edge[]).filter((c) => c.draft.trim()),
  ];
  return drafts.map((c) => ({ id: `edge-${c.id}`, set: "no-ticket", draft: c.draft, questionEvents: [], omitted: [], instructionText: c.instructionText }));
}

// ---------- one review ----------

type Cell = "v4" | "v4+ticket" | "v5" | "v5+ticket";
const TICKET_FILE = "ticket.md";

class MemoryRepo<T> implements Repository<T> {
  constructor(public events: Array<Event<T>> = []) {}
  async append(e: EventInput<T>) {
    const ev = { ...e, schemaVersion: SCHEMA_VERSION, seq: this.events.length + 1 } as Event<T>;
    this.events.push(ev);
    return ev;
  }
  async list() {
    return { events: this.events, skipped: 0 };
  }
  async byDraft(id: string) {
    return this.events.filter((e) => (e as { draftId?: string }).draftId === id);
  }
  async bySession(id: string) {
    return this.events.filter((e) => (e as { sessionId?: string }).sessionId === id);
  }
}

const textSource = (id: string, priority: number, content: string, kind: "session" | "prompt-file"): ContextSource => ({
  id,
  priority,
  collect: async () => ({ fragments: [{ source: id, priority, content, tokens: estimateTokens(content), provenance: { kind, truncated: false, chars: content.length } }] }),
});

function sources(c: Case, withTicketFile: string | undefined): ContextSource[] {
  const list: ContextSource[] = [];
  if (c.session) list.push(textSource("session-slice", 85, c.session, "session"));
  if (withTicketFile !== undefined) {
    list.push({
      id: "prompt-files",
      priority: 80,
      collect: async () =>
        buildPromptFilesResult({
          files: [{ path: TICKET_FILE, folderUri: "file:///workspace", content: withTicketFile }],
          policy: { includeCode: "prompt-files", promptFiles: [TICKET_FILE] },
          missing: 0,
          outside: 0,
          ambiguous: 0,
          excluded: 0,
          duplicate: 0,
          unreadable: 0,
        }),
    });
  }
  for (const o of c.omitted) {
    if (o.source === "prompt-files" && withTicketFile !== undefined) continue;
    const details = o.details && Object.fromEntries(Object.entries(o.details).filter(([k]) => k !== "sourcePath"));
    list.push({ id: o.source, priority: SOURCE_PRIORITIES[o.source as keyof typeof SOURCE_PRIORITIES] ?? 0, collect: async () => ({ fragments: [], omittedReason: o.reason, ...(details ? { details } : {}) }) });
  }
  if (c.notes) list.push(textSource("file-names", 20, c.notes, "prompt-file"));
  return list;
}

async function review(c: Case, cell: Cell, ticket: string | undefined, provider: ModelProvider) {
  const v5 = cell.startsWith("v5");
  const ticketFile = cell === "v4+ticket" ? ticket : undefined;
  // deep-v4 with a ticket: the user @-mentions the ticket file, as they could in the study.
  const draft = ticketFile !== undefined ? `${c.draft}\n\n@${TICKET_FILE}` : c.draft;
  const blockTicket = cell === "v5+ticket" ? ticket : undefined;
  const wrapped: ModelProvider = {
    ...provider,
    complete: (req, signal) => provider.complete(v5 ? toV5(req, blockTicket) : req, signal),
  };
  let n = 0;
  const res = await deepFeedback(
    { draftId: c.id, draft, folders: ["file:///workspace"] },
    {
      provider: wrapped,
      model: "sonnet",
      clock: { now: () => Date.now() },
      ids: () => `${c.id}-${++n}`,
      reviews: new MemoryRepo(),
      questions: new MemoryRepo<Question>(c.questionEvents.map((q) => ({ ...q, draftId: c.id }))),
      redact,
      sources: () => sources(c, ticketFile),
      ...(c.instructionText
        ? { instructions: { load: async () => ({ text: c.instructionText!, files: [] }) }, instructionConfig: { instructionFileNames: ["AGENTS.md", "CLAUDE.md"], shareCode: true } }
        : {}),
    },
  );
  return res;
}

// ---------- main ----------

const kit = resolve(args.kit);
const notes = { A: await kitNotes(join(kit, "tasks", "task-a-search")), B: await kitNotes(join(kit, "tasks", "task-b-settings")) };
const tickets: Record<string, string> = {
  "WEB-482": ticketText(await readFile(join(kit, "materials", "src", "task-a-briefing.html"), "utf8")),
  "WEB-517": ticketText(await readFile(join(kit, "materials", "src", "task-b-briefing.html"), "utf8")),
};
const { cases: study, problems } = await studyCases(resolve(args.study), notes);
const extra = args.extra ? (JSON.parse(await readFile(resolve(args.extra), "utf8")) as { tickets: Record<string, string>; drafts: Array<{ id: string; ticketId: string; draft: string }> }) : undefined;
Object.assign(tickets, extra?.tickets);
const synthetic: Case[] = (extra?.drafts ?? []).map((d) => ({ id: `syn-${d.id}`, set: "synthetic", ticketId: d.ticketId, draft: d.draft, questionEvents: [], omitted: [] }));
for (const c of synthetic) if (!tickets[c.ticketId!]) problems.push(`${c.id}: unknown ticket ${c.ticketId}`);
const only = args.only ? new RegExp(args.only) : undefined;
const all = [...study, ...synthetic, ...noTicketCases()].filter((c) => !only || only.test(c.id));

const runs = Number(args.runs);
const jobs = all.flatMap((c) =>
  (c.ticketId ? (["v4", "v4+ticket", "v5", "v5+ticket"] as Cell[]) : (["v4", "v5"] as Cell[])).flatMap((cell) =>
    Array.from({ length: args["dry-run"] ? 1 : runs }, (_, i) => ({ c, cell, run: i + 1, key: `${c.id}|${cell}|${i + 1}` })),
  ),
);

await mkdir(out, { recursive: true });
await writeFile(join(out, "cases.json"), JSON.stringify({ tickets, cases: all }, null, 2));

const real = createClaudeProvider({ provider: "claude", model: "sonnet", thinkingEffort: "medium" }, { claudePath: process.env.CLAUDE_BIN ?? "claude" });
const seen: ModelRequest[] = [];
const dry: ModelProvider = {
  ...real,
  complete: async (req) => {
    seen.push(req);
    return { text: '{"issues":[],"questions":[],"assumptions":[]}', inputTokens: 0, outputTokens: 0, costUsd: 0 };
  },
};

if (args["dry-run"]) {
  const report: Array<Record<string, unknown>> = [];
  await mkdir(join(out, "samples"), { recursive: true });
  for (const { c, cell } of jobs) {
    const before = seen.length;
    const res = await review(c, cell, c.ticketId ? tickets[c.ticketId] : undefined, dry);
    const req = seen[before];
    const row: Record<string, unknown> = { id: c.id, set: c.set, cell, ok: res.ok, userChars: req?.user.length, systemChars: req?.system.length };
    if (!res.ok) row.error = res.error.code;
    if (res.ok && cell === "v4" && c.logged) {
      const got = Object.fromEntries(res.review.contextManifest.sources.map((s) => [s.source, s.included ? s.tokens : 0]));
      row.replay = Object.fromEntries(["draft", "qa", "session-slice", "file-names"].map((k) => [k, { logged: c.logged![k], replay: got[k] ?? 0 }]));
    }
    report.push(row);
    if (req && (c.id === "P2-A-r2" || c.id === "edge-vague")) await writeFile(join(out, "samples", `${c.id}.${cell}.txt`), `=== SYSTEM\n${req.system}\n\n=== USER\n${req.user}\n`);
  }
  await writeFile(join(out, "dry-run.json"), JSON.stringify({ problems, cases: all.length, report }, null, 2));
  const replays = report.filter((r) => r.replay) as Array<{ id: string; replay: Record<string, { logged: number; replay: number }> }>;
  const off = replays.filter((r) => Object.entries(r.replay).some(([k, v]) => k !== "file-names" && v.logged !== v.replay));
  const notesOff = replays.map((r) => r.replay["file-names"].replay - r.replay["file-names"].logged);
  console.log(`cases: ${all.length} (${["study-review", "study-first", "synthetic", "no-ticket"].map((s) => `${s} ${all.filter((c) => c.set === s).length}`).join(", ")})`);
  console.log(`problems: ${problems.length ? problems.join("; ") : "none"}`);
  console.log(`review errors: ${report.filter((r) => !r.ok).length}`);
  console.log(`replay mismatches (draft, qa, session): ${off.length ? off.map((r) => r.id).join(", ") : "none"} of ${replays.length}`);
  console.log(`file-names tokens, replay minus logged: min ${Math.min(...notesOff)}, max ${Math.max(...notesOff)}`);
  console.log(`paid run: ${all.reduce((n, c) => n + (c.ticketId ? 4 : 2), 0) * runs} calls (${runs} runs per cell)`);
} else {
  const file = join(out, "results.jsonl");
  const done = new Set((await readJsonl<{ key: string; ok: boolean }>(file)).filter((r) => r.ok).map((r) => r.key));
  const todo = jobs.filter((j) => !done.has(j.key));
  console.log(`${todo.length} calls to make, ${done.size} already done`);
  let next = 0;
  let spent = 0;
  const worker = async () => {
    while (next < todo.length) {
      const { c, cell, run, key } = todo[next++];
      const res = await review(c, cell, c.ticketId ? tickets[c.ticketId] : undefined, real);
      const line = res.ok
        ? { key, id: c.id, set: c.set, ticketId: c.ticketId, cell, run, ok: true, promptVersion: cell.startsWith("v5") ? "deep-v5-candidate" : res.review.promptVersion, issues: res.review.issues, questions: res.review.questions.map((q) => ({ question: q.question, why: q.why, options: q.options })), assumptions: res.review.assumptions, usage: res.review.usage, latency: res.review.latency }
        : { key, id: c.id, set: c.set, ticketId: c.ticketId, cell, run, ok: false, error: res.error.code };
      if (res.ok) spent += res.review.usage.costUsd;
      await appendFile(file, `${JSON.stringify(line)}\n`);
      console.log(`${key.padEnd(34)} ${res.ok ? `ok $${res.review.usage.costUsd.toFixed(4)}` : `error ${res.error.code}`}  total $${spent.toFixed(2)}`);
    }
  };
  await Promise.all(Array.from({ length: Number(args.concurrency) }, worker));
  // Failed calls are not retried within a run; rerun the same command to retry them.
}
