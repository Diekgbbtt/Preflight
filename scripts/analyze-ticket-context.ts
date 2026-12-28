// #123 Phase A, step 3: the measures fixed in the issue, per cell, from eval-ticket-context.ts results
// and label-ticket-context.ts labels (category scheme v2) (settle.csv's "settled" column overrides a label when filled in).
// Prints a table and writes summary.json, which holds only aggregates (no draft or finding text).
//
//   node scripts/run-ts.mjs scripts/analyze-ticket-context.ts --run <run dir> --labels <labels dir>

import { deepStrictEqual } from "node:assert";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import edgeCases from "../core/test/fixtures/deep-edge-cases.json";

const { values: args } = parseArgs({ options: { run: { type: "string" }, labels: { type: "string" } } });
if (!args.run || !args.labels) throw new Error("--run and --labels are required");

interface Result {
  key: string;
  id: string;
  set: string;
  ticketId?: string;
  cell: string;
  run: number;
  ok: boolean;
  issues: Array<{ quote: string; problem: string; suggestion: string }>;
  questions: Array<{ question: string }>;
  assumptions: string[];
  usage: { costUsd: number; inputTokens: number; outputTokens: number };
}
type Labels = Record<string, { ticketId: string; draftStates: Record<string, number>; findings: Record<string, { label: string | null }> }>;
type Key = Record<string, Array<{ fid: string; kind: "question" | "issue"; at: Array<{ key: string; index: number }> }>>;

const latest = new Map<string, Result>();
for (const l of (await readFile(join(resolve(args.run), "results.jsonl"), "utf8")).split("\n").filter(Boolean)) {
  const r = JSON.parse(l) as Result;
  if (r.ok) latest.set(r.key, r);
}
const labels = JSON.parse(await readFile(join(resolve(args.labels), "labels.json"), "utf8")) as Labels;
const key = JSON.parse(await readFile(join(resolve(args.labels), "findings-key.json"), "utf8")) as Key;

/** settle.csv rows the human filled in: "<case> <fid>" -> label such as "1:A2" or "3". */
async function settled(): Promise<Map<string, string>> {
  const file = join(resolve(args.labels!), "settle.csv");
  if (!existsSync(file)) return new Map();
  const rows = parseCsv(await readFile(file, "utf8"));
  const col = (n: string) => rows[0].indexOf(n);
  return new Map(rows.slice(1).filter((r) => r[col("settled")]?.trim()).map((r) => [`${r[col("case")]} ${r[col("finding")]}`, r[col("settled")].trim()]));
}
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
const overrides = await settled();

/** Label of each finding position: "<result key> <question|issue> <index>" -> label. */
const labelAt = new Map<string, string | null>();
for (const [caseId, findings] of Object.entries(key)) {
  for (const f of findings) {
    const l = overrides.get(`${caseId} ${f.fid}`) ?? labels[caseId]?.findings[f.fid]?.label ?? null;
    for (const a of f.at) labelAt.set(`${a.key} ${f.kind} ${a.index}`, l);
  }
}

const CELLS = ["v4", "v4+ticket", "v5", "v5+ticket"];
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);

function measures(results: Result[]) {
  let findings = 0, questions = 0, unlabelled = 0, adds = 0, hits = 0, qHits = 0, useful = 0, excludedQ = 0, excludedAll = 0, flagged = 0, missing = 0, covered = 0, cost = 0;
  for (const r of results) {
    cost += r.usage.costUsd;
    const states = labels[r.id]?.draftStates ?? {};
    const hitDetails = new Set<string>();
    const items = [...r.questions.map((_, i) => ["question", i] as const), ...r.issues.map((_, i) => ["issue", i] as const)];
    for (const [kind, i] of items) {
      const l = labelAt.get(`${r.key} ${kind} ${i}`);
      if (!l) {
        unlabelled++;
        continue;
      }
      findings++;
      if (kind === "question") questions++;
      const [cat, detail] = l.split(":");
      // M10's rule: a finding about a scored detail is a hit, whether it adds the detail (1) or refines it (2).
      if (cat === "1" || cat === "2") hits++, kind === "question" && qHits++, hitDetails.add(detail);
      if (cat === "1") adds++;
      if (["1", "2", "3", "5"].includes(cat)) useful++;
      if (cat === "3") flagged++;
      if (cat === "4") excludedAll++, kind === "question" && excludedQ++;
    }
    for (const [d, stated] of Object.entries(states)) if (!stated) missing++, hitDetails.has(d) && covered++;
  }
  const n = results.length;
  return {
    reviews: n,
    findingsPerReview: n ? Math.round((10 * (findings + unlabelled)) / n) / 10 : null,
    questionsPerReview: n ? Math.round((10 * questions) / n) / 10 : null,
    precision: pct(hits, findings),
    precisionQuestions: pct(qHits, questions),
    addsMissing: pct(adds, findings),
    usefulShare: pct(useful, findings),
    excludedQuestions: excludedQ,
    excludedFindings: excludedAll,
    excludedFlagged: flagged,
    recall: pct(covered, missing),
    missingDetails: missing,
    unlabelled,
    costUsd: Math.round(cost * 100) / 100,
  };
}

const ticketResults = [...latest.values()].filter((r) => r.ticketId);
const groups: Record<string, (r: Result) => boolean> = {
  all: () => true,
  study: (r) => r.set.startsWith("study"),
  synthetic: (r) => r.set === "synthetic",
  ...Object.fromEntries([...new Set(ticketResults.map((r) => r.ticketId!))].map((t) => [t, (r: Result) => r.ticketId === t])),
};
const table = Object.fromEntries(Object.entries(groups).map(([g, f]) => [g, Object.fromEntries(CELLS.map((c) => [c, measures(ticketResults.filter((r) => f(r) && r.cell === c))]))]));

// No-ticket drafts: the deep edge-case checks (as in live-check-deep-prompt.ts), deep-v4 vs the candidate.
type Expect = { maxIssues?: number; maxQuestions?: number; questions?: number; findingsMatch?: string; noFindingsMatch?: string; findingsMatchCount?: { pattern: string; max: number } };
const expects = new Map<string, Expect>([["edge-vague", {}], ["edge-clear", { maxIssues: 2 }], ...(edgeCases as Array<{ id: string; expect: Expect }>).map((c) => [`edge-${c.id}`, c.expect] as [string, Expect])]);
function edgeChecks(r: Result): boolean[] {
  const e = expects.get(r.id) ?? {};
  const findings = [...r.assumptions, ...r.questions.map((q) => q.question), ...r.issues.map((i) => i.problem)];
  const text = findings.join("\n");
  const checks = [r.issues.length <= 3 && r.questions.length <= 3 && r.assumptions.length <= 5];
  if (e.questions !== undefined) checks.push(r.questions.length === e.questions);
  if (e.maxIssues !== undefined) checks.push(r.issues.length <= e.maxIssues);
  if (e.maxQuestions !== undefined) checks.push(r.questions.length <= e.maxQuestions);
  if (e.findingsMatch) checks.push(new RegExp(e.findingsMatch, "i").test(text));
  if (e.noFindingsMatch) checks.push(!new RegExp(e.noFindingsMatch, "i").test(text));
  if (e.findingsMatchCount) checks.push(findings.filter((g) => new RegExp(e.findingsMatchCount!.pattern, "i").test(g)).length <= e.findingsMatchCount.max);
  return checks;
}
const noTicket = Object.fromEntries(
  ["v4", "v5"].map((cell) => {
    const rs = [...latest.values()].filter((r) => r.set === "no-ticket" && r.cell === cell);
    const checks = rs.flatMap(edgeChecks);
    return [cell, { reviews: rs.length, checksPassed: checks.filter(Boolean).length, checks: checks.length, findingsPerReview: Math.round((10 * rs.reduce((n, r) => n + r.questions.length + r.issues.length, 0)) / rs.length) / 10 }];
  }),
);

const a = table.all;
const criteria = {
  excludedQuestionsDown75: a.v4.excludedQuestions ? 1 - a["v5+ticket"].excludedQuestions / a.v4.excludedQuestions >= 0.75 : null,
  precisionAtLeast75: (a["v5+ticket"].precision ?? 0) >= 75,
  recallNotLower: (a["v5+ticket"].recall ?? 0) >= (a.v4.recall ?? 0),
  noRegressionWithoutTicket: noTicket.v5.checksPassed / noTicket.v5.checks >= noTicket.v4.checksPassed / noTicket.v4.checks,
};
await writeFile(join(resolve(args.labels), "summary.json"), JSON.stringify({ settledRows: overrides.size, table, noTicket, criteria }, null, 2));

const show = (g: string) => {
  console.log(`\n${g}`);
  console.log("cell        reviews  findings/r  questions/r  precision  prec.Q  adds  useful  recall (missing)  excluded Q  excluded all  flagged  unlabelled  cost");
  for (const c of CELLS) {
    const m = table[g][c];
    console.log(`${c.padEnd(12)}${String(m.reviews).padStart(7)}  ${String(m.findingsPerReview).padStart(10)}  ${String(m.questionsPerReview).padStart(11)}  ${String(m.precision).padStart(8)}%  ${String(m.precisionQuestions).padStart(5)}%  ${String(m.addsMissing).padStart(4)}%  ${String(m.usefulShare).padStart(5)}%  ${`${m.recall}% (${m.missingDetails})`.padStart(16)}  ${String(m.excludedQuestions).padStart(10)}  ${String(m.excludedFindings).padStart(12)}  ${String(m.excludedFlagged).padStart(7)}  ${String(m.unlabelled).padStart(10)}  $${m.costUsd}`);
  }
};
Object.keys(groups).forEach(show);
console.log("\nno ticket (edge-case checks):", JSON.stringify(noTicket));
console.log("criteria:", JSON.stringify(criteria), overrides.size ? `(${overrides.size} settled rows applied)` : "(majority labels only, nothing settled yet)");
