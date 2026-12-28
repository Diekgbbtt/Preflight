// THROWAWAY DEBUG HARNESS (diagnosing-bugs Phase 1) - clearly marked, keep as debug artifact.
// Symptom under test: edit-vague it1 scored all-zero dimensions on three identical calls in the
// v3h trajectory run, after a t0 of 25. Red = the symptom reproduces under the same assembly.
//
//   replay  - deterministic assertions over the recorded run + fixtures + request render (no LLM)
//   probe   - live grader calls on one text; prints parsed dims and (optionally) the raw reply
//
// Build: npx esbuild scripts/debug-v3h-collapse.ts --bundle --platform=node --format=esm \
//   --outfile=/tmp/debug-v3h-collapse.mjs --alias:vscode=./scripts/vscode-stub.ts
//   node /tmp/debug-v3h-collapse.mjs replay
//   node /tmp/debug-v3h-collapse.mjs probe [--text it1|t0|it2|panel|<free text>] [--runs N] [--product] [--no-notes] [--raw]
import { readFile, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { analyze, buildReviewRequest, createClaudeProvider, layeredRejection, parseLayeredScore } from "../core/src/index";
import { V3H_SYSTEM, parseV3H } from "./grader-pathology/v3h";
import { loadFixtures, projectNotesSafe } from "./grader-pathology/deep-channel";

const REPO = process.cwd();
const AX5 = ["context", "changeReq", "target", "scope", "successCriterions"] as const;
const d5 = (d: Record<string, number>) => AX5.map((a) => d[a] ?? 0).join("/");
// Stub: the probe texts name no repo paths, so name resolution cannot change the analysis.
const fileExists = async () => false;

const TEXTS: Record<string, string> = {
  it1: "After any edit to the draft, keep the deep review readable and its open questions answerable and skippable.",
  t0: "Make the deep review survive draft edits.",
  guessed: "Add a task catalog to src/panel/catalogWidget.ts with a unit test for the drop-down.",
  it2: "After any edit to the draft, keep the deep review readable and its open questions answerable and skippable. Submitting answers after an edit records them into the Q&A history with no stale rejection. Improve stays available on the same terms and rewrites the current draft text with the recorded answers. The quick lane keeps its behavior: advice dims while typing and refreshes after the pause.",
  "catalog-vague": "Add a task catalog to the panel.",
  "rules-vague": "Make the rule suggestions better.",
  "answers-vague": "Add controls to the answers.",
  "gaps-vague": "Remove the context gaps list from the deep review.",
  "fewshot-vague": "Add examples to the improved prompt.",
};
// The product-prompt imperative one-liners that collapsed bimodally in the trajectory t0 runs.
const PANEL = ["catalog-vague", "rules-vague", "answers-vague", "gaps-vague", "fewshot-vague"];

async function replay() {
  const out = JSON.parse(await readFile(path.join(REPO, "docs/measurements/grader-pathology-2026-12-09/out-v3h.json"), "utf8"));
  const fixtures = await loadFixtures(path.join(REPO, "scripts/grader-pathology-fixtures.json"));
  const failures: string[] = [];

  console.log("== Q1: is the it1 drop systematic across tasks? (recorded data)");
  for (const t of out.trajectories) {
    const s1 = t.steps[0];
    if (!s1) { console.log(`${t.id.padEnd(15)} t0 ${String(t.t0.total).padStart(3)} -> no steps (t0 gate failed)`); continue; }
    console.log(`${t.id.padEnd(15)} t0 ${String(t.t0.total).padStart(3)} -> it1 ${String(s1.state.total).padStart(3)} (d ${s1.state.total - t.t0.total >= 0 ? "+" : ""}${s1.state.total - t.t0.total}) ${s1.verdict.status}`);
  }

  console.log("== assertions: harness mechanics");
  for (const t of out.trajectories) {
    const fx = fixtures.trajectories.find((f) => f.id === t.id)!;
    const hist = out.draftHistory.find((h) => h.id === t.id)!.snapshots;
    if (hist[0].text !== fx.initialDraft) failures.push(`${t.id}: t0 state text differs from fixture initialDraft`);
    for (let i = 1; i <= 3; i++) {
      const step = t.steps[i - 1];
      const want = fx.iterations[i - 1].integration.integratedDraft;
      if (!hist[i]) { failures.push(`${t.id} it${i}: no draft history snapshot (expected for gate-failed cases only)`); continue; }
      if (hist[i].text !== want) failures.push(`${t.id} it${i}: draft history diverges from fixture`);
      if (hist[i - 1].iteration !== i - 1) failures.push(`${t.id}: history order broken at ${i}`);
      if (!step) continue;
      if (step.state.text !== want) failures.push(`${t.id} it${i}: graded text differs from fixture (WRONG-TEXT bug candidate)`);
      if (!step.state.perRun?.length) failures.push(`${t.id} it${i}: no valid runs recorded`);
      const allZero = step.state.perRun.every((r: { dims: Record<string, number> }) => AX5.every((a) => (r.dims[a] ?? 0) === 0));
      if (allZero) failures.push(`${t.id} it${i}: ALL-ZERO replies while the graded text is correct (model-side candidate)`);
    }
  }

  console.log("== render check: what the request embeds for edit-vague it1");
  const fx = fixtures.trajectories.find((f) => f.id === "edit-vague")!;
  const draft = fx.iterations[0].integration.integratedDraft;
  const analysis = analyze(draft, { fileExists });
  const req = buildReviewRequest(draft, "haiku", { analysis, projectNotes: projectNotesSafe() });
  const embedded = req.user.includes(draft);
  console.log(`user message embeds the it1 draft verbatim: ${embedded}`);
  if (!embedded) failures.push("render: the it1 draft is NOT embedded verbatim in the user message (ASSEMBLY bug candidate)");
  console.log(`user message head: ${req.user.replace(/\s+/g, " ").slice(0, 220)}`);

  console.log(failures.length ? `REPLAY RED:\n- ${failures.join("\n- ")}` : "REPLAY GREEN: texts, order, run counts and request render all consistent");
}

async function probeText(which: "v3h" | "product", textKey: string, draft: string, runs: number, noNotes: boolean, raw: boolean) {
  const analysis = analyze(draft, { fileExists });
  const req0 = buildReviewRequest(draft, "haiku", { analysis, projectNotes: noNotes ? "" : projectNotesSafe() });
  const req = which === "v3h" ? { ...req0, system: V3H_SYSTEM } : req0;
  const provider = createClaudeProvider({ provider: "claude", model: "haiku", thinkingEffort: "medium" }, { claudePath: "claude" });
  let zeroRuns = 0;
  let unparsable = 0;
  for (let i = 1; i <= runs; i++) {
    const res = await provider.complete(req);
    let line: string;
    if (which === "v3h") {
      const p = parseV3H(res.text);
      const dims = p ? { ...p.top, target: p.middle.target, scope: p.middle.consequents } : null;
      const total = dims ? AX5.reduce((s, a) => s + (dims[a] ?? 0), 0) : -1;
      const isZero = !!dims && AX5.every((a) => (dims[a] ?? 0) === 0);
      if (isZero) zeroRuns++;
      if (!dims) unparsable++;
      line = `run ${i}: total ${total} ${isZero ? "ALL-ZERO  <-- RED" : ""} | dims ${dims ? d5(dims) : "unparsable"}`;
    } else {
      const parsed = parseLayeredScore(res.text, draft, { provider: "claude", model: "haiku", thinkingEffort: "medium", scoredAt: new Date().toISOString() });
      if (!parsed) {
        unparsable++;
        const rej = layeredRejection(res.text);
        line = `run ${i}: unparsable (${rej ? (rej.kind === "malformed" ? "malformed" : `cross-check ${rej.top} ${rej.reported} vs ${rej.derived}`) : "no score"})`;
      } else {
        const t = parsed.dimensions;
        const isZero = t.context === 0 && t.changeReq === 0 && t.successCriterions === 0;
        if (isZero) zeroRuns++;
        line = `run ${i}: total ${parsed.score} ${isZero ? "ALL-ZERO  <-- RED" : ""} | tops ${t.context}/${t.changeReq}/${t.successCriterions}${parsed.crossCheck.status === "flag" ? ` flag ${parsed.crossCheck.top}` : ""}`;
      }
    }
    console.log(line);
    if (raw) console.log(`  raw: ${res.text.replace(/\s+/g, " ").slice(0, 700)}`);
  }
  console.log(`=> --text ${textKey} --system ${which}${noNotes ? " --no-notes" : ""}: all-zero ${zeroRuns}/${runs}${unparsable ? `, unparsable ${unparsable}` : ""}`);
  if (which === "v3h" && textKey === "it1" && zeroRuns > 0) console.log("LOOP RED: the user's exact symptom reproduces under the same assembly");
  return { zeroRuns, unparsable };
}

async function probe(args: string[]) {
  const which = args.includes("--product") ? "product" : "v3h";
  const textKey = args.find((a, i) => args[i - 1] === "--text") ?? "it1";
  const runs = Number(args[args.indexOf("--runs") + 1] ?? 3) || 3;
  const noNotes = args.includes("--no-notes");
  const raw = args.includes("--raw");
  const keys = textKey === "panel" ? PANEL : [textKey];
  let zeroTotal = 0;
  let unparsableTotal = 0;
  for (const key of keys) {
    const draft = TEXTS[key] ?? key;
    const result = await probeText(which, key, draft, runs, noNotes, raw);
    zeroTotal += result.zeroRuns;
    unparsableTotal += result.unparsable;
  }
  if (keys.length > 1) {
    console.log(`=> --text panel --system ${which}${noNotes ? " --no-notes" : ""}: all-zero ${zeroTotal}/${keys.length * runs} across ${keys.length} texts${unparsableTotal ? `, unparsable ${unparsableTotal}` : ""}`);
  }
}

const mode = process.argv[2];
if (mode === "replay") await replay();
else if (mode === "probe") await probe(process.argv.slice(3));
else {
  console.log("usage: replay | probe [--text it1|t0|it2|panel|<free text>] [--runs N] [--product] [--no-notes] [--raw]");
  await writeFile(path.join(REPO, "docs/measurements/grader-pathology-2026-12-09/debug-readme.txt"), "debug harness usage: see scripts/debug-v3h-collapse.ts header\n");
}
