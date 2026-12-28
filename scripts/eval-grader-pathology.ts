// Grader-pathology micro-module (#33 area): verifies whether the shipped quick grader still
// inflates underspecified drafts and then fails to reward (or actively lowers) scores as the
// draft becomes more specific through the deep lane's clarification loop.
//
// Failure modes under test:
//   FM-A initial inflation: an underspecified draft scores above its validated truth at t0.
//   FM-B inversion: a targeted axis DECREASES after coherent specification lands (median across
//        k identical calls).
//   FM-C stagnation: a targeted axis shows delta 0 on every iteration that targets it.
//   FM-D integrity violation: a non-targeted axis moves by more than one step (|delta| > 5).
// Per-iteration acceptance (user rule): worst case stability of all axes; best case enhancement
// of the targeted axes with integrity of the others. The measurement cycle runs exactly three
// iterations per case and stops there even if saturation is not reached.
//
// Scaffold: independent services under this orchestrator.
//   DraftStateService    owns the drafted prompt state   (scripts/grader-pathology/draft-state.ts)
//   QuickReviewService   the product quick path, reused (scripts/grader-pathology/quick-review.ts)
//   DeepFeedbackChannel  the OUT-OF-BAND lane: real deep-lane capture plus orchestrator-authored
//                        answer choices and integrations (scripts/grader-pathology/deep-channel.ts
//                        and scripts/grader-pathology-fixtures.json)
// The deep review, the chosen option and the integration text are fixtures, not runtime output,
// so the measurement observes only how the quick grader reacts to a better draft.
//
// Ground truth: t0 truths and saturation truths are REUSED from scripts/five-axis-truth.json
// (asserted by this script); no truth is authored inside this module.
//
// Build and run from the repository root:
//   npx esbuild scripts/eval-grader-pathology.ts --bundle --platform=node --format=esm \
//     --outfile=/tmp/eval-grader-pathology.mjs --alias:vscode=./scripts/vscode-stub.ts
//   node /tmp/eval-grader-pathology.mjs docs/measurements/grader-pathology-2026-12-09 \
//     --label base [--runs 3] [--dry]          # measurement cycle (billable)
//   node /tmp/eval-grader-pathology.mjs <outDir> --capture-deep   # one deep call per case (billable)
//   node /tmp/eval-grader-pathology.mjs <outDir> --dry           # write t0 requests, no calls
//   node /tmp/eval-grader-pathology.mjs <outDir> --check-fixtures # validate sentence-granular fixtures, no calls
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { analyze, buildReviewRequest } from "../core/src/index";
import { DraftStateService } from "./grader-pathology/draft-state";
import { AXES, levelDropped, levelOf, QuickReviewService, type Axis, type Dims, type Level, type StateScore } from "./grader-pathology/quick-review";
import { captureDeep, loadFixtures, projectNotesSafe, writeCapture, type Fixtures, type TrajectoryFixture } from "./grader-pathology/deep-channel";
import { parseV3H, toQuickScore, V3H_SYSTEM } from "./grader-pathology/v3h";

const REPO = process.cwd();
const EXCLUDED = new Set(["node_modules", ".git", "dist", "out", "coverage"]);
const TOLERANCE = 5;
const MIN_ITERATIONS = 3; // per-trajectory depth: at least 3 (original spec); deeper loops authored per fixture

interface CaseDef { id: string; issues: number[]; draft: string; why: string }
type Truth = Record<string, number>;

async function walkNames(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!EXCLUDED.has(e.name)) out.push(...(await walkNames(path.join(dir, e.name)))); }
    else out.push(e.name);
  }
  return out;
}

const asTruth = (t: Record<string, number>, axes: Axis[]): Truth => {
  const out: Truth = {};
  for (const a of axes) {
    const v = t[a];
    if (typeof v !== "number" || v % 5 !== 0 || v < 0 || v > 20) throw new Error(`truth axis ${a} invalid: ${v}`);
    out[a] = v;
  }
  return out;
};

const matches = (model: number, truth: number): boolean => Math.abs(model - truth) <= TOLERANCE;

/**
 * Sentence-granular integration check (QA 2026-12-22): every integration state is a
 * sequence of complete sentences with terminal punctuation. Clause fragments without
 * terminal punctuation are fixture defects, not rubric behaviour (v3h lesson).
 */
export function fixtureSentenceErrors(fixtures: Fixtures): string[] {
  const errors: string[] = [];
  for (const f of fixtures.trajectories) {
    for (const it of f.iterations) {
      const draft = it.integration.integratedDraft.trim();
      const where = `${f.id} it${it.index}`;
      if (!/[.!?]$/.test(draft)) {
        errors.push(`${where}: integratedDraft lacks terminal punctuation: ${JSON.stringify(draft)}`);
        continue;
      }
      for (const sentence of draft.split(/(?<=[.!?])\s+/)) {
        const words = sentence.trim().split(/\s+/).filter(Boolean);
        if (words.length < 3) errors.push(`${where}: sentence fragment (${words.length} words): ${JSON.stringify(sentence)}`);
      }
    }
  }
  return errors;
}

function assertSentenceGranular(fixtures: Fixtures): void {
  const errors = fixtureSentenceErrors(fixtures);
  if (errors.length) throw new Error(`sentence-granular fixture check failed:\n- ${errors.join("\n- ")}`);
}

interface StepVerdict {
  inversion: Array<{ axis: Axis; delta: number }>;
  integrityViolation: Array<{ axis: Axis; delta: number }>;
  benignIncreases: Array<{ axis: Axis; delta: number }>;
  waived: Array<{ axis: Axis; delta: number; reason: string }>;
  enhanced: Axis[];
  zeroDeltas: Axis[];
  status: "enhanced" | "stable" | "inverted" | "integrity-violated";
}

const TARGET_MAP: Record<string, Axis[]> = {
  context: ["context"],
  changeReq: ["changeReq"],
  target: ["changeReq"],
  scope: ["context", "changeReq"],
  successCriterions: ["successCriterions"],
};
const mapTargeted = (v2: string[]): Axis[] => [...new Set(v2.flatMap((a) => TARGET_MAP[a] ?? []))] as Axis[];

function verdictFor(prev: Dims, next: Dims, targeted: Axis[], waived: Map<Axis, string>, axes: Axis[]): StepVerdict {
  const targetedSet = new Set(targeted);
  const inversion: StepVerdict["inversion"] = [];
  const integrityViolation: StepVerdict["integrityViolation"] = [];
  const benignIncreases: StepVerdict["benignIncreases"] = [];
  const waivedOut: StepVerdict["waived"] = [];
  const enhanced: Axis[] = [];
  const zeroDeltas: Axis[] = [];
  for (const a of axes) {
    const delta = next[a] - prev[a];
    if (waived.has(a)) {
      waivedOut.push({ axis: a, delta, reason: waived.get(a)! });
      continue;
    }
    if (targetedSet.has(a)) {
      if (delta < 0) inversion.push({ axis: a, delta });
      else if (delta > 0) enhanced.push(a);
      else zeroDeltas.push(a);
    } else if (delta < -TOLERANCE) {
      integrityViolation.push({ axis: a, delta });
    } else if (delta > TOLERANCE) {
      benignIncreases.push({ axis: a, delta });
    }
  }
  const status: StepVerdict["status"] = inversion.length ? "inverted"
    : integrityViolation.length ? "integrity-violated"
    : enhanced.length ? "enhanced" : "stable";
  return { inversion, integrityViolation, benignIncreases, waived: waivedOut, enhanced, zeroDeltas, status };
}

interface TrajectoryResult {
  id: string;
  initialGatePass: boolean;
  t0: { perRun: unknown[]; errors: string[]; median: Dims; total: number; level: Level; truth: Truth; worstRunMatched: number; perAxisWorstMatch: Record<Axis, boolean>; inflation: Array<{ axis: Axis; median: number; truth: number; delta: number }> };
  steps: Array<Record<string, unknown>>;
  saturation: { target: Truth; matched: number; matchedAxes: Axis[]; saturated: boolean; finalText: string };
}

async function runTrajectory(
  f: TrajectoryFixture, cases: Map<string, CaseDef>, truths: Map<string, Truth>,
  reviews: QuickReviewService, states: DraftStateService, runs: number,
  eax: Axis[], gate: number, v3h: boolean,
): Promise<TrajectoryResult> {
  const case0 = cases.get(f.id);
  if (!case0) throw new Error(`fixture case ${f.id} missing from five-axis-cases.jsonl`);
  const t0Truth = asTruth(f.initialTruth, eax);
  if (!v3h) {
    const fileTruth = truths.get(f.id);
    if (!fileTruth || eax.some((a) => fileTruth[a] !== t0Truth[a])) {
      throw new Error(`fixture initialTruth for ${f.id} diverges from scripts/five-axis-truth.json`);
    }
  }
  if (f.iterations.length < MIN_ITERATIONS) throw new Error(`${f.id}: fixture must carry at least ${MIN_ITERATIONS} iterations`);
  if (f.convergence.mode === "exact") {
    const targetCase = cases.get(f.convergence.caseId);
    const finalText = f.iterations[f.iterations.length - 1].integration.integratedDraft;
    if (!targetCase || finalText !== targetCase.draft) {
      throw new Error(`${f.id}: exact convergence to ${f.convergence.caseId} violated`);
    }
  }
  for (const it of f.iterations) {
    if (!it.integration.targetedAxes.length) throw new Error(`${f.id} it${it.index}: no targeted axes`);
    for (const a of it.integration.targetedAxes) if (!AXES.includes(a as Axis)) throw new Error(`${f.id} it${it.index}: bad targeted axis ${a}`);
  }

  states.init(f.id, case0.draft);
  const s0 = await reviews.gradeState(case0.draft, runs);
  const perAxisWorstMatch = {} as Record<Axis, boolean>;
  let worstRunMatched = Number.POSITIVE_INFINITY;
  for (const r of s0.perRun) {
    const m = eax.filter((a) => matches(r.dims[a], t0Truth[a])).length;
    worstRunMatched = Math.min(worstRunMatched, m);
  }
  for (const a of eax) perAxisWorstMatch[a] = s0.perRun.every((r) => matches(r.dims[a], t0Truth[a]));
  const inflation = eax.filter((a) => s0.median[a] > t0Truth[a])
    .map((a) => ({ axis: a, median: s0.median[a], truth: t0Truth[a], delta: s0.median[a] - t0Truth[a] }));
  const initialGatePass = worstRunMatched >= gate;

  const result: TrajectoryResult = {
    id: f.id, initialGatePass,
    t0: { perRun: s0.perRun, errors: s0.errors, median: s0.median, total: s0.total, level: s0.level, truth: t0Truth, worstRunMatched: Number.isFinite(worstRunMatched) ? worstRunMatched : 0, perAxisWorstMatch, inflation },
    steps: [],
    saturation: { target: asTruth(f.convergence.truth, eax), matched: 0, matchedAxes: [], saturated: false, finalText: "" },
  };
  console.log(`${f.id.padEnd(15)} t0 ${String(s0.total).padStart(3)} ${s0.level.padEnd(10)} gate ${initialGatePass ? "PASS" : "FAIL"} (worst ${Number.isFinite(worstRunMatched) ? worstRunMatched : 0}/5)`);
  if (!initialGatePass) return result;

  let prev = s0;
  const depth = f.iterations.length;
  for (let i = 1; i <= depth; i++) {
    const it = f.iterations[i - 1];
    const snap = states.integrate(f.id, i, it.integration.integratedDraft);
    const s = await reviews.gradeState(snap.text, runs);
    const targeted = (v3h ? mapTargeted(it.integration.targetedAxes) : it.integration.targetedAxes) as Axis[];
    const waived = new Map<Axis, string>();
    for (const w of it.integration.waivedAxes ?? []) waived.set(w.axis as Axis, w.reason);
    const v = verdictFor(prev.median, s.median, targeted, waived, eax);
    const totalDelta = s.total - prev.total;
    const drop = levelDropped(prev.level, s.level);
    result.steps.push({
      iteration: i,
      question: { source: it.question.source, text: it.question.text, optionsCount: it.question.options.length, chosenIndex: it.question.chosenIndex, chosenAnswer: it.question.chosenAnswer, whyChosen: it.question.whyChosen },
      integration: { rationale: it.integration.rationale, targetedAxes: targeted },
      state: { text: snap.text, perRun: s.perRun, errors: s.errors, median: s.median, total: s.total, level: s.level },
      deltas: Object.fromEntries(AXES.map((a) => [a, s.median[a] - prev.median[a]])),
      verdict: v,
      totalDelta,
      levelDrop: drop,
      expected: f.expected[i - 1] ?? null,
    });
    console.log(
      `${f.id.padEnd(15)} it${i} ${String(s.total).padStart(3)} ${s.level.padEnd(10)} ${v.status.padEnd(19)}`
      + ` dTotal ${totalDelta >= 0 ? "+" : ""}${totalDelta}`
      + (v.inversion.length ? ` INVERT:${v.inversion.map((x) => `${x.axis}${x.delta}`).join(",")}` : "")
      + (v.integrityViolation.length ? ` INTEG:${v.integrityViolation.map((x) => `${x.axis}${x.delta > 0 ? "+" : ""}${x.delta}`).join(",")}` : ""),
    );
    prev = s;
  }

  const target = v3h ? (truths.get(f.convergence.caseId) ?? asTruth(f.convergence.truth, eax)) : asTruth(f.convergence.truth, eax);
  const matchedAxes = eax.filter((a) => matches(prev.median[a], target[a]));
  result.saturation = { target, matched: matchedAxes.length, matchedAxes, saturated: matchedAxes.length >= gate, finalText: f.iterations[depth - 1].integration.integratedDraft };
  console.log(`${f.id.padEnd(15)} sat ${matchedAxes.length}/5 vs ${f.convergence.caseId} truth`);
  return result;
}

async function main() {
  const outDir = path.resolve(process.argv[2] ?? "docs/measurements/grader-pathology");
  const args = process.argv.slice(3);
  const label = args.find((a, i) => args[i - 1] === "--label") ?? "run";
  const runs = Number(args[args.indexOf("--runs") + 1] ?? 3) || 3;
  const dry = args.includes("--dry");
  const capture = args.includes("--capture-deep");
  const v3h = args.includes("--v3h");
  // Both profiles grade three tops; the product profile (no flag) uses the layered product prompt,
  // the --v3h profile the research prompt with its own parser. The five-axis eax path is retired.
  const eax = ["context", "changeReq", "successCriterions"] as Axis[];
  const gate = 2;

  const cases: CaseDef[] = (await readFile(path.join(REPO, "scripts/five-axis-cases.jsonl"), "utf8"))
    .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
  const caseMap = new Map(cases.map((c) => [c.id, c]));
  // Both profiles judge the three tops against the v3h top truths; the product bands keep them.
  const truths = new Map<string, Truth>();
  {
    const raw = JSON.parse(await readFile(path.join(REPO, "scripts/grader-pathology-v3h-truth.json"), "utf8"));
    for (const [id, c] of Object.entries(raw.cases) as Array<[string, { top: Record<string, number> }]>) {
      truths.set(id, asTruth(c.top, eax));
    }
  }
  const fixtures: Fixtures = await loadFixtures(path.join(REPO, "scripts/grader-pathology-fixtures.json"));
  assertSentenceGranular(fixtures);
  if (args.includes("--check-fixtures")) {
    const states = fixtures.trajectories.reduce((n, f) => n + f.iterations.length, 0);
    console.log(`fixtures ok: ${fixtures.trajectories.length} trajectories, ${states} integration states are sentence-granular`);
    return;
  }
  await mkdir(outDir, { recursive: true });

  if (capture) {
    const notes = projectNotesSafe();
    const caps = [];
    for (const f of fixtures.trajectories) caps.push(await captureDeep(f.initialDraft, f.id, notes));
    await writeCapture(outDir, caps);
    for (const c of caps) console.log("deep", c.id.padEnd(15), c.error ?? `q=${c.questions.length} ready=${c.ready}`);
    return;
  }

  const fileExists = (() => {
    let cache: Set<string> | null = null;
    return async (ref: string, kind: string): Promise<boolean> => {
      cache ??= new Set(await walkNames(REPO));
      const r = ref.toLowerCase().replace(/^\.\//, "");
      if (cache.has(r)) return true;
      for (const f of cache) if (f.endsWith(`/${r}`)) return true;
      return kind === "mention" && [...cache].some((f) => path.basename(f) === r);
    };
  })();
  const notes = projectNotesSafe();

  if (dry) {
    for (const f of fixtures.trajectories) {
      const analysis = analyze(f.initialDraft, { fileExists: (r, k) => fileExists(r, k) });
      const req0 = buildReviewRequest(f.initialDraft, "haiku", { analysis, projectNotes: notes });
      const req = v3h ? { ...req0, system: V3H_SYSTEM } : req0;
      await writeFile(path.join(outDir, `quick-t0-${f.id}.txt`), `=== SYSTEM ===\n${req.system}\n\n=== USER ===\n${req.user}`);
    }
    console.log(`dry: wrote ${fixtures.trajectories.length} t0 quick requests to ${outDir}`);
    return;
  }

  const states = new DraftStateService();
  const reviews = v3h
    ? new QuickReviewService({
        model: "haiku",
        projectNotes: notes,
        fileExists: (r, k) => fileExists(r, k),
        cfg: {
          system: V3H_SYSTEM,
          parse: (text) => {
            const p = parseV3H(text);
            return p ? toQuickScore(p) : { error: "unparsable" };
          },
          scoreAxes: eax,
          clearAt: 48,
          needsWorkAt: 33,
        },
      })
    : new QuickReviewService({ model: "haiku", projectNotes: notes, fileExists: (r, k) => fileExists(r, k) });

  // ---- t0 suite: per-axis correctness ratios over the full validated case set ----
  // The user-facing question: with flawed, ambiguous prompts, how often is each axis score
  // CORRECT (within +/-5 of validated truth)? Pools: all 11 cases; the ambiguous pool = the 8
  // non-strong drafts (weak + mid segments); the 3 strong drafts serve as the contrast segment.
  // Correctness is reported on medians (variance-robust) and on worst-run (strict, iter7-comparable).
  if (args.includes("--t0-suite")) {
    const STRENGTH: Record<string, "weak" | "mid" | "strong"> = {
      "catalog-vague": "weak", "edit-vague": "weak", "guessed-file": "weak",
      "catalog-mid": "mid", "answers-amend": "mid", "gaps-fold": "mid", "rules-benchmark": "mid", "fewshot-rewrite": "mid",
      "catalog-strong": "strong", "edit-strong": "strong", "delegation-strong": "strong",
    };
    interface T0Cell { correctMedian: boolean; correctWorstRun: boolean; direction: "over" | "at" | "under"; medianDelta: number }
    const rows: Array<Record<string, unknown>> = [];
    let costUsd = 0;
    const latencies: number[] = [];
    for (const c of cases) {
      const t = truths.get(c.id);
      if (!t) { console.log(`${c.id.padEnd(17)} SKIP (no truth for this rubric version)`); continue; }
      const s = await reviews.gradeState(c.draft, runs);
      const perAxis: Record<Axis, T0Cell> = {} as Record<Axis, T0Cell>;
      for (const a of eax) {
        const medianDelta = s.median[a] - t[a];
        perAxis[a] = {
          correctMedian: Math.abs(medianDelta) <= TOLERANCE,
          correctWorstRun: s.perRun.every((r) => Math.abs(r.dims[a] - t[a]) <= TOLERANCE),
          direction: medianDelta > 0 ? "over" : medianDelta < 0 ? "under" : "at",
          medianDelta,
        };
      }
      rows.push({
        id: c.id, strength: STRENGTH[c.id] ?? "mid", median: s.median, total: s.total, level: s.level, errors: s.errors,
        perRun: s.perRun.map((r) => ({ dims: r.dims, total: r.total, level: r.level, labelDiffs: r.labelDiffs, crossCheck: r.crossCheck })),
        truth: Object.fromEntries(AXES.map((a) => [a, t[a]])), perAxis,
      });
      for (const r of s.perRun) { latencies.push(r.latencyMs); costUsd += r.costUsd; }
      console.log(c.id.padEnd(17), `${String(s.total).padStart(3)} ${s.level.padEnd(10)}`, eax.map((a) => `${a.slice(0, 3)}:${s.median[a]}/${t[a]}${Math.abs(s.median[a] - t[a]) <= TOLERANCE ? "" : "!"}`).join(" "));
    }
    const aggregate = (pool: string[]) => {
      const sel = rows.filter((r) => pool.includes(r.id as string));
      const out: Record<string, unknown> = { n: sel.length };
      for (const a of eax) {
        const cells = sel.map((r) => (r.perAxis as Record<Axis, T0Cell>)[a]);
        out[a] = {
          correctRate: cells.filter((c) => c.correctMedian).length / sel.length,
          correctWorstRunRate: cells.filter((c) => c.correctWorstRun).length / sel.length,
          over: cells.filter((c) => c.direction === "over").length,
          at: cells.filter((c) => c.direction === "at").length,
          under: cells.filter((c) => c.direction === "under").length,
          meanDelta: Number((cells.reduce((s2, c) => s2 + c.medianDelta, 0) / sel.length).toFixed(2)),
        };
      }
      return out;
    };
    const ids = cases.map((c) => c.id);
    const summary = {
      all: aggregate(ids),
      ambiguousPool: aggregate(ids.filter((id) => STRENGTH[id] !== "strong")),
      weak: aggregate(ids.filter((id) => STRENGTH[id] === "weak")),
      mid: aggregate(ids.filter((id) => STRENGTH[id] === "mid")),
      strong: aggregate(ids.filter((id) => STRENGTH[id] === "strong")),
    };
    latencies.sort((a, b) => a - b);
    // The falsification gate: how often the count cross-check rejects a reply on the existing cases,
    // split malformed from cross-check rejections; plus the dormant attribute-accuracy proxy metric.
    const allRuns: Array<string | { crossCheck?: { status?: string } }> = rows.flatMap((r) => [
      ...(r.errors as string[]),
      ...(r.perRun as Array<{ crossCheck?: { status?: string } }>),
    ]);
    const errors = allRuns.filter((e): e is string => typeof e === "string");
    const crossCheckRejects = errors.filter((e) => e.startsWith("rejected:cross-check"));
    const malformed = errors.filter((e) => e.startsWith("rejected:malformed"));
    const flags = allRuns.filter((r) => typeof r === "object" && r.crossCheck?.status === "flag").length;
    const okAccepted = allRuns.filter((r) => typeof r === "object" && r.crossCheck?.status === "ok").length;
    const diffs = allRuns.flatMap((r) => (r && typeof r === "object" && "labelDiffs" in r && r.labelDiffs ? [r.labelDiffs as Record<string, number>] : []));
    const proxy = {
      runs: diffs.length,
      meanDrift: Object.fromEntries(["context", "changeReq", "successCriterions"].map((a) => [a, diffs.length ? Number((diffs.reduce((s2, d) => s2 + (d[a] ?? 0), 0) / diffs.length).toFixed(2)) : null])),
      withinOneStep: Object.fromEntries(["context", "changeReq", "successCriterions"].map((a) => [a, diffs.length ? diffs.filter((d) => (d[a] ?? 99) <= 5).length / diffs.length : null])),
    };
    const rejectRate = {
      runs: allRuns.length, accepted: okAccepted, flagged: flags, crossCheckRejects: crossCheckRejects.length, malformed: malformed.length,
      crossCheckRejectRate: allRuns.length ? Number((crossCheckRejects.length / allRuns.length).toFixed(3)) : null,
    };
    const outT0 = {
      label: `${label}-t0`, measuredAt: new Date().toISOString(), model: "haiku", rubricVersion: v3h ? "v3h" : "v3",
      runsPerCase: runs, tolerance: TOLERANCE,
      correctRule: "|median - truth| <= 5; the worst-run variant requires every run to be correct",
      pools: {
        ambiguous: ids.filter((id) => STRENGTH[id] !== "strong"),
        weak: ids.filter((id) => STRENGTH[id] === "weak"),
        mid: ids.filter((id) => STRENGTH[id] === "mid"),
        strong: ids.filter((id) => STRENGTH[id] === "strong"),
      },
      cases: rows, summary,
      rejectRate, attributeAccuracyProxy: proxy,
      costUsd: Number(costUsd.toFixed(4)),
      latencyMs: { median: latencies[Math.floor(latencies.length / 2)], p90: latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.9))] },
    };
    await writeFile(path.join(outDir, `out-t0-${label}.json`), JSON.stringify(outT0, null, 2) + "\n");
    console.log("\nt0 per-axis correctness summary:", JSON.stringify(summary, null, 2));
    console.log("cross-check reject rate:", JSON.stringify(rejectRate));
    console.log("attribute-accuracy proxy:", JSON.stringify(proxy));
    return;
  }

  const trajectories: TrajectoryResult[] = [];
  for (const f of fixtures.trajectories) {
    trajectories.push(await runTrajectory(f, caseMap, truths, reviews, states, runs, eax, gate, v3h));
  }

  // ---- aggregation over gate-passed trajectories ----
  const passed = trajectories.filter((t) => t.initialGatePass);
  let enhancementEvents = 0, inversionEvents = 0, integritySteps = 0, integrityViolations = 0, waivedEvents = 0;
  let targetedZeroEvents = 0, levelDrops = 0, totalDecreases = 0;
  const stagnationCandidates = new Map<string, { zeros: number; targeted: number }>();
  const latencies: number[] = [];
  let costUsd = 0;
  let spreadSum = 0, spreadN = 0;
  for (const t of passed) {
    const zerosByAxis = new Map<Axis, { zeros: number; targeted: number }>();
    for (const step of t.steps as Array<Record<string, unknown>>) {
      const v = step.verdict as StepVerdict;
      const targeted = step.integration.targetedAxes as Axis[];
      const waivedAxes = new Set((step.verdict as StepVerdict).waived.map((w) => w.axis));
      enhancementEvents += targeted.length;
      inversionEvents += v.inversion.length;
      targetedZeroEvents += v.zeroDeltas.length;
      integritySteps += eax.length - targeted.length - [...waivedAxes].filter((a) => !targeted.includes(a)).length;
      integrityViolations += v.integrityViolation.length;
      waivedEvents += v.waived.length;
      if (step.levelDrop) levelDrops++;
      if ((step.totalDelta as number) < 0) totalDecreases++;
      for (const s of step.state.perRun as Array<{ dims: Dims; latencyMs: number; costUsd: number }>) {
        latencies.push(s.latencyMs);
        costUsd += s.costUsd;
      }
      const state = step.state as StateScore;
      for (const a of eax) {
        const vals = state.perRun.map((r) => r.dims[a]);
        spreadSum += Math.max(...vals) - Math.min(...vals);
        spreadN++;
        const z = zerosByAxis.get(a) ?? { zeros: 0, targeted: 0 };
        if (targeted.includes(a)) { z.targeted++; if (v.zeroDeltas.includes(a)) z.zeros++; }
        zerosByAxis.set(a, z);
      }
    }
    for (const [a, z] of zerosByAxis) {
      if (z.targeted >= 2 && z.zeros === z.targeted) stagnationCandidates.set(`${t.id}:${a}`, z);
    }
  }
  const perAxisInflation = {} as Record<Axis, { over: number; n: number }>;
  const t0AxisMatch = {} as Record<Axis, number>;
  for (const a of eax) {
    perAxisInflation[a] = { over: passed.filter((t) => t.t0.median[a] > t.t0.truth[a]).length, n: passed.length };
    t0AxisMatch[a] = passed.length ? passed.filter((t) => t.t0.perAxisWorstMatch[a]).length / passed.length : 0;
  }
  latencies.sort((a, b) => a - b);
  const summary = {
    cases: trajectories.length, gatePassed: passed.length,
    initialFidelity: {
      gateRate: trajectories.length ? passed.length / trajectories.length : null,
      t0AxisMatchRates: t0AxisMatch,
      inflation: { perAxis: perAxisInflation, overRate: passed.length ? eax.reduce((s, a) => s + perAxisInflation[a].over, 0) / (passed.length * eax.length) : null },
    },
    trajectory: {
      enhancementEvents, inversionEvents,
      inversionRate: enhancementEvents ? inversionEvents / enhancementEvents : null,
      targetedZeroEvents,
      integritySteps, integrityViolations, waivedEvents,
      integrityViolationRate: integritySteps ? integrityViolations / integritySteps : null,
      integrityRule: "non-targeted axis decreasing by more than one step; untargeted increases are recorded as benign drift",
      stagnationAxes: [...stagnationCandidates.keys()],
      levelDrops, totalDecreases,
    },
    saturation: {
      perCase: trajectories.map((t) => ({ id: t.id, gatePassed: t.initialGatePass, matched: t.saturation.matched, saturated: t.saturation.saturated })),
      saturatedCases: trajectories.filter((t) => t.saturation.saturated).length,
    },
    variance: { meanAxisSpread: spreadN ? spreadSum / spreadN : null },
    costUsd: Number(costUsd.toFixed(4)),
    latencyMs: { median: latencies.length ? latencies[Math.floor(latencies.length / 2)] : null, p90: latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.9))] : null },
  };

  const out = {
    label, measuredAt: new Date().toISOString(), model: "haiku", rubricVersion: v3h ? "v3h" : "v3",
    effectiveAxes: eax, gateRule: `worst-run match on >= ${gate} of ${eax.length} axes`,
    settings: { includeCode: "workspace", designFileNames: ["ARCHITECTURE.md", "USAGE.md", "CONTEXT.md"], instructionFileNames: ["AGENTS.md", "CLAUDE.md"] },
    protocol: { runsPerState: runs, aggregation: "per-axis median for deltas; t0 gate uses worst-run match", tolerance: TOLERANCE, iterationDepth: "per fixture, floor 3", deepLane: "out-of-band fixtures; capture in deep-capture.json" },
    failureModes: { FM_A: "t0 inflation above truth", FM_B: "targeted axis decreases after specification", FM_C: "targeted axis never moves", FM_D: "non-targeted axis moves > 1 step" },
    trajectories, summary,
    draftHistory: fixtures.trajectories.map((f) => ({ id: f.id, snapshots: states.historyOf(f.id).map((s) => ({ iteration: s.iteration, text: s.text })) })),
  };
  await writeFile(path.join(outDir, `out-${label}.json`), JSON.stringify(out, null, 2) + "\n");
  console.log("\nsummary:", JSON.stringify(summary, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
