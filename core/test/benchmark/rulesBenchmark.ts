/**
 * Rules benchmark (#3): how many vague prompts the rules catch, and how many
 * good prompts they wrongly flag. Data and sources: ./README.md.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "../../src";

export interface BenchPrompt {
  id: string;
  prompt: string;
}

export type Split = "dev" | "held-out";

/** Share of each set kept out of rule tuning. */
export const HELD_OUT_PERCENT = 30;

export function loadSet(name: "vague" | "good", dir = __dirname): BenchPrompt[] {
  return readFileSync(join(dir, `${name}.jsonl`), "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as BenchPrompt);
}

/** Stable split by id (FNV-1a), so adding prompts never moves existing ones. */
export function splitOf(id: string): Split {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100 < HELD_OUT_PERCENT ? "held-out" : "dev";
}

export interface Judged {
  id: string;
  flagged: boolean;
  /** Rules with a warning or error finding. Info hints are not counted. */
  rules: string[];
}

/** Same decision as the hook: `analyze().shouldClarify`, no workspace context. */
export function judge(p: BenchPrompt): Judged {
  const a = analyze(p.prompt);
  const rules = [...new Set(a.findings.filter((f) => f.severity !== "info").map((f) => f.rule))];
  return { id: p.id, flagged: a.shouldClarify, rules };
}

export interface RuleRow {
  rule: string;
  /** Vague prompts where the rule fired. */
  vagueHits: number;
  /** Good prompts where the rule fired. */
  goodHits: number;
}

export interface SplitResult {
  vague: number;
  good: number;
  caught: number;
  falseAlarms: number;
  recall: number;
  falseAlarmRate: number;
  rules: RuleRow[];
}

export function score(vague: Judged[], good: Judged[]): SplitResult {
  const caught = vague.filter((j) => j.flagged).length;
  const falseAlarms = good.filter((j) => j.flagged).length;
  const rows = new Map<string, RuleRow>();
  const row = (rule: string) => rows.get(rule) ?? rows.set(rule, { rule, vagueHits: 0, goodHits: 0 }).get(rule)!;
  for (const j of vague) for (const r of j.rules) row(r).vagueHits++;
  for (const j of good) for (const r of j.rules) row(r).goodHits++;
  return {
    vague: vague.length,
    good: good.length,
    caught,
    falseAlarms,
    recall: vague.length ? caught / vague.length : 0,
    falseAlarmRate: good.length ? falseAlarms / good.length : 0,
    rules: [...rows.values()].sort((a, b) => b.vagueHits + b.goodHits - (a.vagueHits + a.goodHits) || a.rule.localeCompare(b.rule)),
  };
}

export function run(vague: BenchPrompt[], good: BenchPrompt[]): Record<Split, SplitResult> {
  const pick = (set: BenchPrompt[], s: Split) => set.filter((p) => splitOf(p.id) === s).map(judge);
  return {
    dev: score(pick(vague, "dev"), pick(good, "dev")),
    "held-out": score(pick(vague, "held-out"), pick(good, "held-out")),
  };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function format(results: Record<Split, SplitResult>, showHeldOutRules = false): string {
  const out: string[] = [];
  for (const split of ["held-out", "dev"] as const) {
    const r = results[split];
    out.push(
      `${split}: vague caught ${r.caught}/${r.vague} (${pct(r.recall)}), ` +
        `good wrongly flagged ${r.falseAlarms}/${r.good} (${pct(r.falseAlarmRate)})`,
    );
  }
  // Per-rule numbers guide tuning, so by default they come from the dev split only.
  const split: Split = showHeldOutRules ? "held-out" : "dev";
  const r = results[split];
  out.push("", `Per rule (${split}, warnings and errors only):`, "rule                 vague hits    good hits");
  for (const row of r.rules) {
    out.push(
      `${row.rule.padEnd(20)} ${`${row.vagueHits}/${r.vague}`.padStart(10)} ${`${row.goodHits}/${r.good}`.padStart(12)}`,
    );
  }
  return out.join("\n");
}
