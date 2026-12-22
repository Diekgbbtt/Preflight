// Quick-lane scoring for the QA outcome-label pilot drafts.
// Run against the shipped v4 prompt (e7d3867 core) with haiku, effort medium, 3 calls per draft.
import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import * as path from "node:path";
import {
  analyze, buildReviewRequest, createClaudeProvider, layeredRejection, parseLayeredScore, QUICK_PROMPT_VERSION,
} from "../core/src/index";

const KIT = process.env.STUDY_KIT ?? "/Users/diekgbbtt/Preflight/.worktrees/preflight-study-kit";
const OUT = process.env.PILOT_OUT ?? path.resolve("docs/measurements/qa-outcome-labels-2026-12-22");
const RUNS = Number(process.env.QUICK_RUNS ?? 3) || 3;

interface Draft { id: string; pairId: string; task: "A" | "B"; condition: "full" | "paired"; draft: string }
interface Sample {
  run: number;
  latencyMs: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  parsed: boolean;
  rejection?: string;
  dimensions?: { context: number; changeReq: number; successCriterions: number };
  details?: Record<string, number>;
  score?: number;
  level?: string;
  labels?: Record<string, string[]>;
  crossCheck?: unknown;
}
interface DraftScores {
  draftId: string; task: "A" | "B"; condition: "full" | "paired"; validRuns: number;
  medians: { context: number; changeReq: number; successCriterions: number; score: number } | null;
  meanLabelCounts?: Record<string, number>;
  samples: Sample[];
}

async function fileExistsFor(task: "A" | "B") {
  const root = path.join(KIT, "tasks", task === "A" ? "task-a-search" : "task-b-settings");
  const exists = async (p: string) => stat(p).then(() => true, () => false);
  return async (ref: string, kind: string): Promise<boolean> => {
    const clean = ref.replace(/^\.\//, "");
    if (await exists(path.join(root, clean))) return true;
    if (kind === "mention") {
      const base = path.basename(clean);
      const walk = async (dir: string): Promise<boolean> => {
        for (const e of await readdir(dir, { withFileTypes: true })) {
          if (e.name === "node_modules") continue;
          const full = path.join(dir, e.name);
          if (e.isDirectory()) { if (await walk(full)) return true; }
          else if (e.name === base) return true;
        }
        return false;
      };
      return walk(root);
    }
    return false;
  };
}

async function notesFor(task: "A" | "B"): Promise<string> {
  const root = path.join(KIT, "tasks", task === "A" ? "task-a-search" : "task-b-settings");
  const entries = (await readdir(root)).filter((n) => n !== "node_modules" && n !== "dist").sort();
  return `Top-level entries: ${entries.join(", ")}`;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

async function main(): Promise<void> {
  if (QUICK_PROMPT_VERSION !== "v4") throw new Error(`expected shipped quick prompt v4, got ${QUICK_PROMPT_VERSION}`);
  const raw = JSON.parse(await readFile(path.join(OUT, "drafts.json"), "utf8")) as { drafts: Draft[] };
  const provider = createClaudeProvider({ provider: "claude", model: "haiku", thinkingEffort: "medium" }, { claudePath: "claude" });
  const results: DraftScores[] = [];
  const existsCache = { A: await fileExistsFor("A"), B: await fileExistsFor("B") };
  const notesCache = { A: await notesFor("A"), B: await notesFor("B") };
  for (const draft of raw.drafts) {
    const analysis = analyze(draft.draft, { fileExists: existsCache[draft.task] });
    const request = buildReviewRequest(draft.draft, "haiku", { analysis, projectNotes: notesCache[draft.task] });
    const samples: Sample[] = [];
    for (let i = 1; i <= RUNS; i++) {
      const started = Date.now();
      try {
        const res = await provider.complete(request);
        const latencyMs = Date.now() - started;
        const parsed = parseLayeredScore(res.text, draft.draft, {
          provider: "claude", model: "haiku", thinkingEffort: "medium", scoredAt: new Date().toISOString(),
        });
        if (!parsed) {
          const rej = layeredRejection(res.text);
          const rejection = rej
            ? rej.kind === "malformed" ? "malformed" : `cross-check:${rej.top}:${rej.reported}:${rej.derived}`
            : "no-score";
          samples.push({ run: i, latencyMs, costUsd: res.costUsd, inputTokens: res.inputTokens, outputTokens: res.outputTokens, parsed: false, rejection });
          console.log(`${draft.id} run ${i}: rejected ${rejection}`);
          continue;
        }
        const sample: Sample = {
          run: i, latencyMs, costUsd: res.costUsd, inputTokens: res.inputTokens, outputTokens: res.outputTokens,
          parsed: true, dimensions: parsed.dimensions, details: parsed.details, score: parsed.score,
          level: parsed.level, labels: parsed.labels, crossCheck: parsed.crossCheck,
        };
        samples.push(sample);
        console.log(`${draft.id} run ${i}: score ${parsed.score} tops ${parsed.dimensions.context}/${parsed.dimensions.changeReq}/${parsed.dimensions.successCriterions}`);
      } catch (e) {
        samples.push({
          run: i, latencyMs: Date.now() - started, costUsd: 0, inputTokens: 0, outputTokens: 0, parsed: false,
          rejection: `cli-error:${(e as Error).message.split("\n")[0].slice(0, 80)}`,
        });
        console.log(`${draft.id} run ${i}: cli error`);
      }
    }
    const valid = samples.filter((s) => s.parsed);
    let medians: DraftScores["medians"] = null;
    let meanLabelCounts: Record<string, number> | undefined;
    if (valid.length) {
      medians = {
        context: median(valid.map((s) => s.dimensions!.context)),
        changeReq: median(valid.map((s) => s.dimensions!.changeReq)),
        successCriterions: median(valid.map((s) => s.dimensions!.successCriterions)),
        score: median(valid.map((s) => s.score!)),
      };
      meanLabelCounts = {};
      for (const key of Object.keys(valid[0].labels ?? {})) {
        meanLabelCounts[key] = Number((valid.reduce((sum, s) => sum + (s.labels?.[key]?.length ?? 0), 0) / valid.length).toFixed(2));
      }
    }
    results.push({
      draftId: draft.id, task: draft.task, condition: draft.condition, validRuns: valid.length, medians, meanLabelCounts, samples,
    });
  }
  const out = {
    meta: {
      measuredAt: new Date().toISOString(), quickPromptVersion: QUICK_PROMPT_VERSION, model: "haiku", thinkingEffort: "medium",
      rubricVersion: "v3", runsPerDraft: RUNS, source: "shipped v4 prompt from e7d3867 core",
    },
    drafts: results,
  };
  await writeFile(path.join(OUT, "quick-scores.json"), JSON.stringify(out, null, 2) + "\n");
  const totalCost = results.flatMap((r) => r.samples).reduce((s, x) => s + x.costUsd, 0);
  console.log(`quick scoring done: ${results.length} drafts, cost ${totalCost.toFixed(4)} USD`);
}

main().catch((e) => { console.error(e); process.exit(1); });
