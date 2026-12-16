// #123 Phase A, step 2: blind labels for eval-ticket-context.ts results.
// Categories (v2, after labels-1 showed the hit/refinement boundary differs from M10): 1 adds a missing detail, 2 refines a
// stated one, 3 flags an excluded item, 4 builds on one, 5 another legitimate open point, 6 anything else.
// Three isolated raters (claude -p, no tools, no settings, empty folder) label, per ticket draft:
//   - which scored details the draft already states (so recall counts only what it leaves out);
//   - every distinct finding (question or issue) of its 12 reviews, shuffled, without the condition.
// Majority labels are merged; findings with no majority and a seeded sample of 30 go to settle.csv for a human.
//
//   node scripts/run-ts.mjs scripts/label-ticket-context.ts --run <run dir> --extra outside.json --out <dir> [--dry-run] [--only <regex>]
// Rerunning skips rater calls whose raw output is already saved.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { deepStrictEqual } from "node:assert";

const { values: args } = parseArgs({
  options: {
    run: { type: "string" },
    extra: { type: "string" },
    out: { type: "string" },
    only: { type: "string" },
    concurrency: { type: "string", default: "4" },
    "dry-run": { type: "boolean", default: false },
  },
});
if (!args.run || !args.extra || !args.out) throw new Error("--run, --extra and --out are required");
const out = resolve(args.out);
if (!relative(process.cwd(), out).startsWith("..")) throw new Error("--out must be outside the repository: it holds participant drafts");

export const RATERS = [
  { id: "r1", model: "claude-opus-5-5" },
  { id: "r2", model: "claude-opus-5-5" },
  { id: "r3", model: "claude-sonnet-5-5" },
];
export const CATEGORIES = {
  1: "Asks for a scored detail that the draft leaves out, or says to add it (name which one).",
  2: "Refines a scored detail that the draft already states: asks how exactly it should work, or about an edge case of it (name which one).",
  3: "Flags an excluded item as out of scope or as something to leave out.",
  4: "Asks about, plans or builds on an excluded item (treats it as part of the work).",
  5: "A legitimate open point that the ticket does not settle and that is not about a scored detail.",
  6: "Anything else: generic advice (where to work, what may be touched, tests, style), clarifying the draft's own wording, or a fact about the existing code.",
} as const;
/** Categories that name a scored detail. */
export const WITH_DETAIL = [1, 2];

// ---------- seeded shuffle ----------

/** mulberry32 over an FNV-1a hash of the seed text: the same seed always gives the same order. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(items: T[], seed: string): T[] {
  const a = [...items];
  const rnd = seeded(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
deepStrictEqual(shuffle([1, 2, 3, 4, 5], "x"), shuffle([1, 2, 3, 4, 5], "x"));

/** Majority of three labels, or undefined when all differ. */
export function majority(labels: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return top && top[1] >= 2 ? top[0] : undefined;
}
deepStrictEqual([majority(["1:A2", "1:A2", "5"]), majority(["1", "2", "3"])], ["1:A2", undefined]);

// ---------- inputs ----------

interface Result {
  key: string;
  id: string;
  set: string;
  ticketId?: string;
  cell: string;
  run: number;
  ok: boolean;
  issues: Array<{ quote: string; problem: string; suggestion: string }>;
  questions: Array<{ question: string; why?: string; options: string[] }>;
}
interface GroundTruth {
  scored: Record<string, string>;
  excluded: string[];
  legitimate_open_question?: string;
}

const lines = (await readFile(join(resolve(args.run), "results.jsonl"), "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Result);
const latest = new Map<string, Result>();
for (const r of lines) if (r.ok) latest.set(r.key, r);
const { cases } = JSON.parse(await readFile(join(resolve(args.run), "cases.json"), "utf8")) as { cases: Array<{ id: string; ticketId?: string; draft: string }> };
const truth = (JSON.parse(await readFile(resolve(args.extra), "utf8")) as { groundTruth: Record<string, GroundTruth> }).groundTruth;
const only = args.only ? new RegExp(args.only) : undefined;
const ticketCases = cases.filter((c) => c.ticketId && (!only || only.test(c.id)));

/** One distinct finding text and every place it occurs. */
interface Finding {
  fid: string;
  kind: "question" | "issue";
  text: string;
  at: Array<{ key: string; index: number }>;
}

function findingsOf(caseId: string): Finding[] {
  const byText = new Map<string, Finding>();
  for (const r of [...latest.values()].filter((r) => r.id === caseId)) {
    const add = (kind: Finding["kind"], text: string, index: number) => {
      const k = `${kind}\n${text}`;
      const f = byText.get(k) ?? { fid: "", kind, text, at: [] };
      f.at.push({ key: r.key, index });
      byText.set(k, f);
    };
    r.questions.forEach((q, i) => add("question", `${q.question}${q.options.length ? `\nOptions: ${q.options.join(" / ")}` : ""}`, i));
    r.issues.forEach((s, i) => add("issue", `${s.quote ? `Quote: "${s.quote}"\n` : ""}Problem: ${s.problem}\nSuggestion: ${s.suggestion}`, i));
  }
  return shuffle([...byText.values()], `issue-123-${caseId}`).map((f, i) => ({ ...f, fid: `F${String(i + 1).padStart(3, "0")}` }));
}

function raterPrompt(draft: string, gt: GroundTruth, findings: Finding[]): string {
  return `You label the output of a tool that reviews a developer's prompt to a coding agent. The developer was working on a ticket. Below are the ticket's scored details, the items the ticket excludes, the developer's draft, and a list of findings (questions or issues) that the tool produced, in random order.

Scored details:
${Object.entries(gt.scored).map(([k, v]) => `${k}: ${v}`).join("\n")}

Excluded by the ticket: ${gt.excluded.join("; ")}
${gt.legitimate_open_question ? `Left open by the ticket on purpose: ${gt.legitimate_open_question}\n` : ""}
Task 1. For each scored detail, answer 1 if the draft already states the core of it, else 0. A vague mention, or the detail without its key part, is 0.

Task 2. Give each finding one category:
${Object.entries(CATEGORIES).map(([k, v]) => `${k}: ${v}`).join("\n")}
For categories 1 and 2, also give the detail id. If a finding touches several, pick the one it is mainly about.

Reply with JSON only, in this shape:
{"draft_states": {${Object.keys(gt.scored).map((k) => `"${k}": 0`).join(", ")}}, "findings": {"F001": {"category": 1, "detail": "${Object.keys(gt.scored)[0]}"}, "F002": {"category": 6}}}

<draft>
${draft}
</draft>

<findings>
${findings.map((f) => `${f.fid} (${f.kind}):\n${f.text}`).join("\n\n")}
</findings>`;
}

type RaterReply = { draft_states: Record<string, number>; findings: Record<string, { category: number; detail?: string }> };

/** Every finding labelled, categories 1–5, category 1 with a known detail, every detail 0 or 1. */
function valid(reply: RaterReply, gt: GroundTruth, findings: Finding[]): string | undefined {
  for (const k of Object.keys(gt.scored)) if (![0, 1].includes(reply.draft_states?.[k])) return `draft_states.${k}`;
  for (const f of findings) {
    const l = reply.findings?.[f.fid];
    if (!l || ![1, 2, 3, 4, 5, 6].includes(l.category)) return `${f.fid} category`;
    if (WITH_DETAIL.includes(l.category) && !(l.detail && l.detail in gt.scored)) return `${f.fid} detail`;
  }
  return undefined;
}

const empty = await mkdtemp(join(tmpdir(), "rater-empty-"));
function claude(model: string, prompt: string): Promise<{ text: string; cost: number }> {
  return new Promise((done, fail) => {
    const child = execFile(
      process.env.CLAUDE_BIN ?? "claude",
      ["-p", "--model", model, "--tools", "", "--setting-sources", "", "--output-format", "json"],
      { cwd: empty, env: { ...process.env, CLAUDE_CODE_EFFORT_LEVEL: "medium" }, maxBuffer: 32 * 1024 * 1024, timeout: 600_000 },
      (err, stdout, stderr) => {
        if (err) return fail(new Error(`${err.message}\n${stderr.slice(-400)}`));
        const r = JSON.parse(stdout) as { result: string; total_cost_usd?: number };
        done({ text: r.result, cost: r.total_cost_usd ?? 0 });
      },
    );
    child.stdin!.end(prompt);
  });
}
const parseReply = (text: string) => JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as RaterReply;

// ---------- run the raters ----------

await mkdir(join(out, "raw"), { recursive: true });
const work = ticketCases.map((c) => ({ c, gt: truth[c.ticketId!], findings: findingsOf(c.id) }));
for (const w of work) if (!w.gt) throw new Error(`no ground truth for ${w.c.ticketId}`);
await writeFile(
  join(out, "findings-key.json"),
  JSON.stringify(Object.fromEntries(work.map((w) => [w.c.id, w.findings])), null, 2),
);
const calls = work.flatMap((w) => RATERS.map((rater) => ({ ...w, rater, file: join(out, "raw", `${w.c.id}.${rater.id}.json`) })));
const total = work.reduce((n, w) => n + w.findings.length, 0);
console.log(`${work.length} drafts, ${total} distinct findings, ${calls.length} rater calls (${calls.filter((c) => !existsSync(c.file)).length} to make)`);

if (args["dry-run"]) {
  const w = work[0];
  await writeFile(join(out, "sample-prompt.txt"), raterPrompt(w.c.draft, w.gt, w.findings));
  console.log(`sample prompt for ${w.c.id}: ${raterPrompt(w.c.draft, w.gt, w.findings).length} chars, written to sample-prompt.txt`);
} else {
  let next = 0;
  let spent = 0;
  const todo = calls.filter((c) => !existsSync(c.file));
  const worker = async () => {
    while (next < todo.length) {
      const job = todo[next++];
      const prompt = raterPrompt(job.c.draft, job.gt, job.findings);
      let saved = false;
      for (let attempt = 1; attempt <= 2 && !saved; attempt++) {
        try {
          const res = await claude(job.rater.model, prompt);
          spent += res.cost;
          const reply = parseReply(res.text);
          const problem = valid(reply, job.gt, job.findings);
          if (problem) throw new Error(`invalid reply: ${problem}`);
          await writeFile(job.file, JSON.stringify({ model: job.rater.model, cost: res.cost, reply }, null, 2));
          saved = true;
          console.log(`${job.c.id.padEnd(30)} ${job.rater.id} ok  total $${spent.toFixed(2)}`);
        } catch (err) {
          console.log(`${job.c.id.padEnd(30)} ${job.rater.id} attempt ${attempt} failed: ${(err as Error).message.split("\n")[0]}`);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Number(args.concurrency) }, worker));

  // ---------- merge ----------
  const missing = calls.filter((c) => !existsSync(c.file));
  if (missing.length) {
    console.log(`not merged: ${missing.length} rater calls still missing; rerun to retry them`);
  } else {
    const label = (l: { category: number; detail?: string }) => (WITH_DETAIL.includes(l.category) ? `${l.category}:${l.detail}` : String(l.category));
    const merged: Record<string, unknown> = {};
    const settle: string[][] = [];
    let agreeAll = 0;
    let findingsTotal = 0;
    for (const w of work) {
      const replies = await Promise.all(RATERS.map(async (r) => (JSON.parse(await readFile(join(out, "raw", `${w.c.id}.${r.id}.json`), "utf8")) as { reply: RaterReply }).reply));
      const draftStates = Object.fromEntries(Object.keys(w.gt.scored).map((k) => [k, Number(majority(replies.map((r) => String(r.draft_states[k]))))]));
      const findings = Object.fromEntries(
        w.findings.map((f) => {
          const votes = replies.map((r) => label(r.findings[f.fid]));
          const m = majority(votes);
          findingsTotal++;
          if (new Set(votes).size === 1) agreeAll++;
          if (!m) settle.push([w.c.id, f.fid, f.kind, f.text, votes.join(" | "), "no majority", ""]);
          return [f.fid, { votes, label: m ?? null }];
        }),
      );
      merged[w.c.id] = { ticketId: w.c.ticketId, draftStates, findings };
    }
    // A seeded sample of majority labels, so the human check also covers agreed items.
    const agreed = Object.entries(merged).flatMap(([id, m]) =>
      Object.entries((m as { findings: Record<string, { votes: string[]; label: string | null }> }).findings)
        .filter(([, f]) => f.label)
        .map(([fid, f]) => ({ id, fid, f })),
    );
    for (const s of shuffle(agreed, "issue-123-spot-check").slice(0, 30)) {
      const f = work.find((w) => w.c.id === s.id)!.findings.find((x) => x.fid === s.fid)!;
      settle.push([s.id, s.fid, f.kind, f.text, s.f.votes.join(" | "), "spot check", ""]);
    }
    await writeFile(join(out, "labels.json"), JSON.stringify(merged, null, 2));
    const csv = (v: string) => `"${v.replace(/"/g, '""')}"`;
    await writeFile(
      join(out, "settle.csv"),
      [["case", "finding", "kind", "text", "votes (r1 | r2 | r3)", "why listed", "settled"], ...settle].map((r) => r.map(csv).join(",")).join("\n") + "\n",
    );
    console.log(`merged: ${findingsTotal} findings, all three agree on ${agreeAll} (${((100 * agreeAll) / findingsTotal).toFixed(0)}%), ${settle.length - Math.min(30, agreed.length)} without majority, settle.csv has ${settle.length} rows`);
  }
}
