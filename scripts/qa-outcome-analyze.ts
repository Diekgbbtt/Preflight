// Analyse the QA outcome-label pilot: pair full versus paired drafts, apply labels, exact McNemar.
import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import * as path from "node:path";

const OUT = process.env.PILOT_OUT ?? path.resolve("docs/measurements/qa-outcome-labels-2026-12-22");

interface KeyEntry { runCode: string; draftId: string; task: "A" | "B"; pairId: string; condition: "full" | "paired" }
interface AgentResult { exitCode: number | null; timedOut: boolean; wallMs: number; parseOk: boolean; costUsd?: number; numTurns?: number; isError?: boolean }
interface ScoreResult { ok: boolean; details: Record<string, string>; openMet: number; allOpenMet: boolean; decoy?: string; guardrail?: string; packageChanged: boolean; scoringError: boolean }
interface RunResult { runCode: string; task: "A" | "B"; agent: AgentResult; score: ScoreResult }
interface LabelFile { entries?: Record<string, { clarification?: boolean; note?: string }> }
type Label = "succeeded-first-send" | "needed-clarification" | "failed";

async function exists(p: string): Promise<boolean> { try { await stat(p); return true; } catch { return false; } }

function choose2(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}
function mcnemarExact(b: number, c: number): number {
  const n = b + c;
  if (n === 0) return 1;
  let tail = 0;
  for (let k = 0; k <= Math.min(b, c); k++) tail += choose2(n, k);
  return Math.min(1, 2 * tail / Math.pow(2, n));
}

async function main(): Promise<void> {
  const keyFile = JSON.parse(await readFile(path.join(OUT, "pilot-key.json"), "utf8")) as { seed: number; entries: KeyEntry[] };
  const labels: LabelFile = await exists(path.join(OUT, "labels.json"))
    ? JSON.parse(await readFile(path.join(OUT, "labels.json"), "utf8")) as LabelFile
    : { entries: {} };
  const quickFile = await exists(path.join(OUT, "quick-scores.json"))
    ? JSON.parse(await readFile(path.join(OUT, "quick-scores.json"), "utf8")) as { drafts: Array<{ draftId: string; medians: { changeReq: number; score: number } | null; validRuns: number }> }
    : null;
  const quickByDraft = new Map((quickFile?.drafts ?? []).map((d) => [d.draftId, d]));

  const runs: Array<KeyEntry & { result?: RunResult; label?: Label; clarification?: boolean }> = [];
  for (const entry of keyFile.entries) {
    const resultPath = path.join(OUT, "runs", entry.runCode, "result.json");
    if (!await exists(resultPath)) { runs.push({ ...entry }); continue; }
    const result = JSON.parse(await readFile(resultPath, "utf8")) as RunResult;
    const clarification = Boolean(labels.entries?.[entry.runCode]?.clarification);
    const label: Label = !result.score.ok || result.score.scoringError
      ? "failed"
      : clarification
        ? "needed-clarification"
        : result.score.allOpenMet
          ? "succeeded-first-send"
          : "failed";
    runs.push({ ...entry, result, label, clarification });
  }

  const completed = runs.filter((r) => r.result);
  const pairs = [...new Set(keyFile.entries.map((e) => e.pairId))].sort();
  const pairRows = pairs.map((pairId) => {
    const members = runs.filter((r) => r.pairId === pairId);
    const full = members.find((r) => r.condition === "full");
    const paired = members.find((r) => r.condition === "paired");
    const quick = (r?: typeof full) => {
      if (!r) return null;
      const q = quickByDraft.get(r.draftId);
      return q ? { validRuns: q.validRuns, medians: q.medians } : null;
    };
    return {
      pairId, task: full?.task ?? paired?.task,
      full: full?.result ? { runCode: full.runCode, label: full.label, openMet: full.result.score.openMet, decoy: full.result.score.decoy, guardrail: full.result.score.guardrail, packageChanged: full.result.score.packageChanged, costUsd: full.result.agent.costUsd, wallMs: full.result.agent.wallMs, quick: quick(full) } : null,
      paired: paired?.result ? { runCode: paired.runCode, label: paired.label, openMet: paired.result.score.openMet, decoy: paired.result.score.decoy, guardrail: paired.result.score.guardrail, packageChanged: paired.result.score.packageChanged, costUsd: paired.result.agent.costUsd, wallMs: paired.result.agent.wallMs, quick: quick(paired) } : null,
    };
  });
  const completePairs = pairRows.filter((p) => p.full && p.paired);
  let b = 0, c = 0;
  for (const p of completePairs) {
    if (p.full!.label === "succeeded-first-send" && p.paired!.label !== "succeeded-first-send") b++;
    if (p.paired!.label === "succeeded-first-send" && p.full!.label !== "succeeded-first-send") c++;
  }
  const success = (label?: Label) => label === "succeeded-first-send";
  const count = (cond: "full" | "paired") => completePairs.filter((p) => success(cond === "full" ? p.full!.label : p.paired!.label)).length;
  const allLabels = completed.map((r) => r.label);
  const summary = {
    generatedAt: new Date().toISOString(),
    seed: keyFile.seed,
    plannedDrafts: keyFile.entries.length,
    completedRuns: completed.length,
    completePairs: completePairs.length,
    success: {
      full: { successes: count("full"), n: completePairs.length },
      paired: { successes: count("paired"), n: completePairs.length },
      discordantFullOnly: b,
      discordantPairedOnly: c,
      exactMcNemarP: mcnemarExact(b, c),
    },
    labels: {
      succeeded: allLabels.filter((l) => l === "succeeded-first-send").length,
      clarification: allLabels.filter((l) => l === "needed-clarification").length,
      failed: allLabels.filter((l) => l === "failed").length,
    },
    outcomeVariance: {
      openMetDistribution: [0, 1, 2, 3, 4].map((n) => ({ openMet: n, runs: completed.filter((r) => r.result!.score.openMet === n).length })),
      allOpenMet: completed.filter((r) => r.result!.score.allOpenMet).length,
      decoyNotMet: completed.filter((r) => r.result!.score.decoy !== "MET").length,
      guardrailNotMet: completed.filter((r) => r.result!.score.guardrail && r.result!.score.guardrail !== "MET").length,
      packageChanged: completed.filter((r) => r.result!.score.packageChanged).length,
      scoringErrors: completed.filter((r) => r.result!.score.scoringError).length,
    },
    cost: {
      totalUsd: Number(completed.reduce((s, r) => s + (r.result!.agent.costUsd ?? 0), 0).toFixed(4)),
      meanUsd: completed.length ? Number((completed.reduce((s, r) => s + (r.result!.agent.costUsd ?? 0), 0) / completed.length).toFixed(4)) : 0,
      quickTotalUsd: quickFile ? null : null,
    },
    pairRows,
    runs: runs.map((r) => ({
      runCode: r.runCode, task: r.task, pairId: r.pairId, condition: r.condition,
      completed: Boolean(r.result), label: r.label, clarification: r.clarification ?? false,
      agent: r.result ? { exitCode: r.result.agent.exitCode, timedOut: r.result.agent.timedOut, wallMs: r.result.agent.wallMs, costUsd: r.result.agent.costUsd, numTurns: r.result.agent.numTurns } : null,
      score: r.result ? r.result.score : null,
    })),
  };
  await writeFile(path.join(OUT, "analysis.json"), JSON.stringify(summary, null, 2) + "\n");
  console.log(`completed ${completed.length}/${keyFile.entries.length} runs, ${completePairs.length}/${pairs.length} complete pairs`);
  for (const p of pairRows) {
    console.log(`${p.pairId} task ${p.task}: full=${p.full ? `${p.full.label} (${p.full.openMet}/4)` : "pending"} paired=${p.paired ? `${p.paired.label} (${p.paired.openMet}/4)` : "pending"}`);
  }
  console.log(JSON.stringify({ success: summary.success, labels: summary.labels, outcomeVariance: summary.outcomeVariance, cost: summary.cost }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
