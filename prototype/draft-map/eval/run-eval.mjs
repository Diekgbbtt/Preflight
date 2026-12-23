// Evaluation harness for the throwaway draft-map TypeSafe MVP.
// Live TypeSafe decision calls supply leaf probabilities; consumers remain mocked and seeded.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createTypeSafeProvider, MODEL_ID, ENDPOINT } from "../typesafe.mjs";
import {
  createDraftMapEngine, deriveTops, weightedTotal, rankMissingLeaves, countLeaves, perturbDraftMap,
  ALL_LEAVES, LABEL_KEYS, RUBRIC_VERSION, leafKey,
} from "../draft-map.mjs";
import { createTriggerState, stepTrigger, isFresh, wordCount, DEFAULT_TRIGGER_POLICY } from "../trigger.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const FIX = join(HERE, "fixtures");
const OUT_DIR = join(HERE, "results");
mkdirSync(OUT_DIR, { recursive: true });

const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const draftsDoc = loadJson(join(FIX, "drafts.json"));
const goldDoc = loadJson(join(FIX, "gold.json"));
const baselineOutputs = loadJson(join(FIX, "baseline-outputs.json"));
const recorded = loadJson(join(FIX, "baseline-recorded.json"));
const reconciledTruth = loadJson(join(FIX, "reconciled-cascade-truth.json"));
const snapshot = loadJson(resolve(HERE, "../rubric-snapshot.json"));

const leafDetailByLabel = new Map(ALL_LEAVES.map((leaf) => [leaf.label, leaf.detail]));
for (const [draftId, row] of Object.entries(goldDoc.drafts)) {
  for (const [bucket, labels] of Object.entries(row.goldLabels)) {
    if (!LABEL_KEYS.includes(bucket)) throw new Error(`gold fixture ${draftId} has unknown bucket ${bucket}`);
    for (const label of labels) {
      const detail = leafDetailByLabel.get(label);
      if (detail !== bucket) throw new Error(`gold fixture ${draftId} label ${label} belongs to ${detail ?? "unknown"}, not ${bucket}`);
    }
  }
}

const CLAIMED_THRESHOLD = 0.20;
const K = 3;

const normalize = (s) => String(s).trim().toLowerCase();
const leafLabels = new Set(ALL_LEAVES.map((l) => l.label));

function parseRegex(source) {
  const m = /^\/(.*)\/([a-z]*)$/.exec(source);
  if (!m) throw new Error(`bad regex fixture ${source}`);
  return new RegExp(m[1], m[2]);
}
function matchesFact(text, fact) {
  const all = (fact.all ?? []).map(parseRegex);
  const any = (fact.any ?? []).map(parseRegex);
  if (all.length ? !all.every((re) => re.test(text)) : false) return false;
  if (any.length ? !any.some((re) => re.test(text)) : false) return false;
  if (!all.length && !any.length) return false;
  return true;
}
function factCoverage(text, taskId) {
  const facts = goldDoc.tasks[taskId].facts;
  const matched = facts.filter((f) => matchesFact(text, f));
  return { matched: matched.length, total: facts.length, ratio: matched.length / facts.length, ids: matched.map((f) => f.id) };
}

function goldTop(draftId) {
  const goldLabels = goldDoc.drafts[draftId].goldLabels;
  const tops = deriveTops(goldLabels);
  return { tops, total: weightedTotal(tops) };
}
function goldGaps(draftId) {
  const labels = goldDoc.drafts[draftId].goldLabels;
  const present = new Set();
  for (const bucket of LABEL_KEYS) {
    for (const label of labels[bucket] ?? []) present.add(`${bucket}::${normalize(label)}`);
  }
  const gaps = [];
  for (const bucket of LABEL_KEYS) {
    const leaves = bucket === "successCriterions" ? snapshot.PROOF_LEAVES : snapshot.DETAIL_LEAVES[bucket];
    for (const leaf of leaves) {
      if (leaf.conditional) continue;
      if (!present.has(`${bucket}::${normalize(leaf.label)}`)) gaps.push(leaf.label);
    }
  }
  return gaps;
}
function canonicalTarget(label) {
  if (!label) return null;
  const hit = [...leafLabels].find((l) => normalize(l) === normalize(label));
  return hit ?? null;
}
function evalTargets(targets, gapList, forbiddenList = []) {
  const gapSet = new Set(gapList.map(normalize));
  const forbiddenSet = new Set(forbiddenList.map(normalize));
  const top = targets.slice(0, K);
  const valid = top.map(canonicalTarget);
  const hits = valid.filter((t) => t && gapSet.has(normalize(t)));
  const uniqueHits = new Set(hits.map(normalize));
  const forbidden = valid.filter((t) => t && forbiddenSet.has(normalize(t)));
  const malformed = valid.filter((t) => !t);
  const dup = valid.filter((t, i) => t && valid.indexOf(t) !== i);
  return {
    emitted: valid.length,
    top: top.slice(0, K),
    hits: hits.length,
    precisionAt3: hits.length / K,
    recallAt3: gapList.length ? uniqueHits.size / gapList.length : 0,
    uniqueHits: uniqueHits.size,
    goldGaps: gapList.length,
    forbiddenRate: K ? forbidden.length / K : 0,
    malformedRate: valid.length ? malformed.length / valid.length : 0,
    duplicateRate: valid.length ? dup.length / valid.length : 0,
    irrelevantRate: K ? (K - hits.length) / K : 0,
  };
}

function scoreMetrics(predictions, truthTops) {
  const topNames = ["context", "changeReq", "successCriterions"];
  const perTop = {};
  let topPairs = 0;
  let correctPairs = 0;
  let sumAbsStep = 0;
  let sumWeightedAbs = 0;
  for (let i = 0; i < predictions.length; i++) {
    sumWeightedAbs += Math.abs(weightedTotal(predictions[i]) - weightedTotal(truthTops[i]));
  }
  for (const name of topNames) {
    let correct = 0;
    let signed = 0;
    let absStep = 0;
    for (let i = 0; i < predictions.length; i++) {
      const pred = predictions[i][name];
      const truth = truthTops[i][name];
      const ok = Math.abs(pred - truth) <= 5;
      if (ok) correct++;
      signed += pred - truth;
      absStep += Math.abs(pred - truth) / 5;
      topPairs++;
      if (ok) correctPairs++;
      sumAbsStep += Math.abs(pred - truth) / 5;
    }
    perTop[name] = {
      correctRate: correct / predictions.length,
      correctCount: correct,
      n: predictions.length,
      meanSignedDelta: Number((signed / predictions.length).toFixed(2)),
      meanAbsoluteStepError: Number((absStep / predictions.length).toFixed(3)),
    };
  }
  return {
    n: predictions.length,
    perTop,
    topPairAccuracy: correctPairs / topPairs,
    topPairCorrect: correctPairs,
    topPairs,
    meanAbsoluteStepError: Number((sumAbsStep / topPairs).toFixed(3)),
    weightedScoreMAE: Number((sumWeightedAbs / predictions.length).toFixed(2)),
  };
}

function bootstrapCI(values, stat = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length, B = 2000) {
  if (!values.length) return [null, null];
  let state = 20261222;
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const stats = [];
  for (let b = 0; b < B; b++) {
    const sample = [];
    for (let i = 0; i < values.length; i++) sample.push(values[Math.floor(rnd() * values.length)]);
    stats.push(stat(sample));
  }
  stats.sort((a, b) => a - b);
  return [Number(stats[Math.floor(0.025 * B)].toFixed(4)), Number(stats[Math.floor(0.975 * B)].toFixed(4))];
}

function dirSizeBytes(dir) {
  let total = 0;
  try {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) total += dirSizeBytes(p);
      else total += statSync(p).size;
    }
  } catch { /* absent */ }
  return total;
}

const VARIANT = process.argv[2] ?? "fixed-40";
const VARIANTS = ["fixed-40", "calibrated-40", "calibrated-47"];
if (!VARIANTS.includes(VARIANT)) throw new Error(`unknown variant ${VARIANT}; expected ${VARIANTS.join(", ")}`);
const REPEATS = Number(process.env.DRAFT_MAP_REPEATS ?? 1);
if (!Number.isInteger(REPEATS) || REPEATS < 1) throw new Error(`DRAFT_MAP_REPEATS must be a positive integer, got ${process.env.DRAFT_MAP_REPEATS}`);
const POLICY_PATH = resolve(process.env.DRAFT_MAP_POLICY ?? join(OUT_DIR, "calibrated-policy.json"));
const OUTPUT_FILE = process.env.DRAFT_MAP_OUT ? resolve(process.env.DRAFT_MAP_OUT) : join(OUT_DIR, VARIANT === "fixed-40" ? "results.json" : `${VARIANT}-results.json`);
const calibratedPolicy = VARIANT === "fixed-40" ? null : loadJson(POLICY_PATH);
const provider = createTypeSafeProvider({ includeApplicability: VARIANT === "calibrated-47" });
const enginePolicy = VARIANT === "fixed-40"
  ? {}
  : VARIANT === "calibrated-40"
    ? { leafThresholds: calibratedPolicy.leafThresholds40 }
    : {
      leafThresholds: calibratedPolicy.leafThresholds47,
      applicabilityThresholds: calibratedPolicy.applicabilityThresholds,
    };
const engine = createDraftMapEngine({ provider, policy: enginePolicy });

function median(values) {
  if (!values.length) throw new Error("median needs at least one value");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function medianTopsFromRuns(runs) {
  return {
    context: median(runs.map((run) => run.tops.context)),
    changeReq: median(runs.map((run) => run.tops.changeReq)),
    successCriterions: median(runs.map((run) => run.tops.successCriterions)),
  };
}
function aggregateRepeatedMaps(text, runs) {
  const runTops = runs.map((run) => run.tops);
  if (runs.length === 1) return { map: runs[0], medianTops: runTops[0], runTops };
  const probabilities = {};
  for (const leaf of ALL_LEAVES) {
    const key = leafKey(leaf);
    probabilities[key] = median(runs.map((run) => {
      const evidence = run.leafEvidence.find((item) => item.detail === leaf.detail && item.leaf === leaf.label);
      if (!evidence) throw new Error(`missing leaf evidence for ${key}`);
      return evidence.probability;
    }));
  }
  const hasApplicability = runs[0].applicability != null;
  let applicability = null;
  if (hasApplicability) {
    applicability = {};
    for (const bucket of LABEL_KEYS) {
      applicability[bucket] = median(runs.map((run) => {
        const value = run.applicability?.[bucket]?.probability;
        if (typeof value !== "number") throw new Error(`missing applicability evidence for ${bucket}`);
        return value;
      }));
    }
  }
  const syntheticResult = {
    model: runs[0].modelId,
    questionSetVersion: runs[0].questionSetVersion,
    questionSetHash: runs[0].questionSetHash,
    probabilities,
    applicability,
    usage: null,
    latencyMs: median(runs.map((run) => run.provider?.latencyMs ?? 0)),
  };
  return { map: engine.reduceResult(text, syntheticResult), medianTops: medianTopsFromRuns(runs), runTops };
}
async function analyzeRepeated(text) {
  const runs = [];
  for (let i = 0; i < REPEATS; i++) runs.push(await engine.analyzeDraft(text));
  return aggregateRepeatedMaps(text, runs);
}

const results = {
  meta: {
    generatedAt: new Date().toISOString(),
    mode: "live TypeSafe decision calls; mocked consumers; seeded fixtures",
    variant: VARIANT,
    repeats: REPEATS,
    aggregationRule: REPEATS > 1
      ? "score tops: per-draft median across repeats; leaf evidence: per-leaf median probability across repeats"
      : "single run",
    rubricVersion: RUBRIC_VERSION,
    modelId: MODEL_ID,
    questionSetVersion: provider.questionSetVersion,
    questionSetHash: provider.questionSetHash,
    leafPresentThreshold: engine.policy.leafPresentThreshold,
    goldFixtureVersion: goldDoc.meta.version,
    reconciledTruth: {
      file: "eval/fixtures/reconciled-cascade-truth.json",
      validatedPool: reconciledTruth.meta.validatedPool,
      selfDerivedPool: reconciledTruth.meta.selfDerivedPool,
      reconciliations: reconciledTruth.meta.reconciliations,
    },
    calibratedPolicy: calibratedPolicy ? {
      file: POLICY_PATH,
      selectionRule: calibratedPolicy.meta.selectionRule,
      calibrationResultsSha256: calibratedPolicy.meta.calibrationResultsSha256,
      thresholds: VARIANT === "calibrated-40" ? "leafThresholds40" : "leafThresholds47 + applicabilityThresholds",
    } : null,
    fixtureDrafts: draftsDoc.drafts.length,
    seeds: [1, 2, 3],
    errorModes: ["detail_swap", "part_drop", "threshold_noise", "false_present"],
    degradationThreshold: CLAIMED_THRESHOLD,
  },
};

// ---- clean maps on 8 study-kit drafts ----
const cleanMaps = {};
const cleanRuns = {};
const cleanMapStarted = Date.now();
for (const d of draftsDoc.drafts) {
  const repeated = await analyzeRepeated(d.draft);
  cleanMaps[d.id] = repeated.map;
  cleanRuns[d.id] = repeated;
}
results.meta.cleanMapTotalMs = Date.now() - cleanMapStarted;
results.meta.questionSetHash = provider.questionSetHash;
results.meta.afterCleanMapsStats = engine.stats();

// ---- Score suite: 15 cascade cases, reconciled truth, primary validated 11-case pool ----
const fiveAxisCases = readFileSync(resolve(ROOT, "scripts/five-axis-cases.jsonl"), "utf8")
  .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
const baselineScoreFile = loadJson(resolve(ROOT, "docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json"));
const baselineCaseById = new Map(baselineScoreFile.cases.map((c) => [c.id, c]));
const scoreTruth = fiveAxisCases.map((c) => reconciledTruth.cases[c.id].top);
const scoreBaselinePreds = fiveAxisCases.map((c) => {
  const m = baselineCaseById.get(c.id)?.median;
  return { context: m.context, changeReq: m.changeReq, successCriterions: m.successCriterions };
});
const scoreTreatmentPreds = [];
const scorePerCase = [];
for (const c of fiveAxisCases) {
  const repeated = await analyzeRepeated(c.draft);
  const map = repeated.map;
  const truthEntry = reconciledTruth.cases[c.id];
  const truth = truthEntry.top;
  scoreTreatmentPreds.push(repeated.medianTops);
  scorePerCase.push({
    id: c.id,
    pool: truthEntry.pool,
    truth,
    baseline: scoreBaselinePreds[scoreTreatmentPreds.length - 1],
    treatment: repeated.medianTops,
    treatmentMapTops: map.tops,
    runTops: repeated.runTops,
    treatmentTotal: weightedTotal(repeated.medianTops),
    truthTotal: weightedTotal(truth),
    treatmentLabels: map.labels,
    treatmentScore: map.score,
    modelId: map.modelId,
    usage: map.provider.usage,
    latencyMs: map.provider.latencyMs,
    leafEvidence: map.leafEvidence,
  });
}
const primaryCaseIndices = scorePerCase.map((row, index) => (row.pool === "validated" ? index : -1)).filter((index) => index >= 0);
const selfDerivedIndices = scorePerCase.map((row, index) => (row.pool === "self-derived" ? index : -1)).filter((index) => index >= 0);
const allCaseIndices = scorePerCase.map((_, index) => index);
const pickMetrics = (indices) => ({
  baselineRecorded: scoreMetrics(indices.map((i) => scoreBaselinePreds[i]), indices.map((i) => scoreTruth[i])),
  treatment: scoreMetrics(indices.map((i) => scoreTreatmentPreds[i]), indices.map((i) => scoreTruth[i])),
});
results.quickScoreAccuracy = {
  suite: "11 independently validated cascade cases, reconciled truth",
  pool: "validated",
  ...pickMetrics(primaryCaseIndices),
  baselineRecordedReported: baselineScoreFile.summary?.all ?? null,
  baselineRejectRate: baselineScoreFile.rejectRate ?? null,
  perCase: scorePerCase,
  selfDerived: {
    suite: "4 self-derived vague cascade cases, reconciled truth",
    pool: "self-derived",
    ...pickMetrics(selfDerivedIndices),
  },
  all15: {
    suite: "15 cascade cases, reconciled truth",
    pool: "all",
    ...pickMetrics(allCaseIndices),
  },
};

// Study-kit seeded gold score accuracy (8 drafts)
const studyKitTruthTops = draftsDoc.drafts.map((d) => goldTop(d.id).tops);
const studyKitPredTops = draftsDoc.drafts.map((d) => cleanRuns[d.id].medianTops);
results.studyKitScoreAccuracy = {
  suite: "8 seeded study-kit drafts versus reconciled orchestrator-authored goldLabels",
  treatment: scoreMetrics(studyKitPredTops, studyKitTruthTops),
  perDraft: draftsDoc.drafts.map((d) => ({
    id: d.id, state: d.state, task: d.task,
    goldTops: goldTop(d.id),
    treatmentTops: cleanRuns[d.id].medianTops,
    treatmentMapTops: cleanMaps[d.id].tops,
    runTops: cleanRuns[d.id].runTops,
    treatmentScore: cleanMaps[d.id].score,
    modelId: cleanMaps[d.id].modelId,
    usage: cleanMaps[d.id].provider.usage,
    latencyMs: cleanMaps[d.id].provider.latencyMs,
    leafEvidence: cleanMaps[d.id].leafEvidence,
  })),
};

// ---- Calibration examples from QUICK_SYSTEM (disjoint domain) ----
const calibrationDoc = loadJson(join(FIX, "calibration.json"));
const calibrationRows = [];
let calExpected = 0, calHit = 0, calPred = 0, calPredHit = 0;
for (const ex of calibrationDoc.examples) {
  const repeated = await analyzeRepeated(ex.draft);
  const map = repeated.map;
  const expectedPairs = [];
  for (const bucket of LABEL_KEYS) for (const leaf of ex.expected[bucket] ?? []) expectedPairs.push(`${bucket}::${normalize(leaf)}`);
  const predPairs = [];
  for (const bucket of LABEL_KEYS) for (const leaf of map.labels[bucket] ?? []) predPairs.push(`${bucket}::${normalize(leaf)}`);
  const expectedSet = new Set(expectedPairs);
  const predSet = new Set(predPairs);
  const hit = expectedPairs.filter((p) => predSet.has(p));
  const predHit = predPairs.filter((p) => expectedSet.has(p));
  calExpected += expectedPairs.length;
  calHit += hit.length;
  calPred += predPairs.length;
  calPredHit += predHit.length;
  calibrationRows.push({
    id: ex.id, expected: expectedPairs, predicted: predPairs,
    hits: hit, precision: predPairs.length ? predHit.length / predPairs.length : 0,
    recall: expectedPairs.length ? hit.length / expectedPairs.length : 0,
    provider: {
      modelId: map.modelId,
      usage: map.provider.usage,
      latencyMs: map.provider.latencyMs,
    },
    leafEvidence: map.leafEvidence,
  });
}
results.calibration = {
  suite: "four QUICK_SYSTEM disjoint-domain examples (inspection only, not evaluation gold)",
  leafRecall: { hits: calHit, expected: calExpected, rate: calExpected ? Number((calHit / calExpected).toFixed(4)) : 0 },
  leafPrecision: { hits: calPredHit, predicted: calPred, rate: calPred ? Number((calPredHit / calPred).toFixed(4)) : 0 },
  rows: calibrationRows,
};

// ---- Quick suggestions relevance ----
const suggestionRows = [];
for (const d of draftsDoc.drafts) {
  const gaps = goldGaps(d.id);
  const treatmentTargets = cleanMaps[d.id].missing.slice(0, K).map((m) => m.leaf);
  const baselineItems = [
    ...(baselineOutputs.drafts[d.id]?.findings ?? []).map((f) => ({ kind: "finding", text: f.message })),
    ...(baselineOutputs.drafts[d.id]?.questions ?? []).map((q) => ({ kind: "question", text: q })),
  ];
  const seededTargets = goldDoc.drafts[d.id]?.baselineSuggestionTargets ?? [];
  if (seededTargets.length !== baselineItems.length) {
    throw new Error(`baseline target mismatch for ${d.id}: ${seededTargets.length} targets vs ${baselineItems.length} items`);
  }
  const baselineTargets = seededTargets.map((t) => canonicalTarget(t));
  suggestionRows.push({
    draftId: d.id, task: d.task, state: d.state, goldGaps: gaps,
    baseline: evalTargets(baselineTargets, gaps),
    treatment: evalTargets(treatmentTargets, gaps, goldDoc.drafts[d.id]?.forbiddenQuestionTargets ?? []),
    baselineItems: baselineItems.map((it, i) => ({ ...it, target: baselineTargets[i] })),
    treatmentItems: cleanMaps[d.id].missing.slice(0, K),
  });
}
function aggregateSuggestion(arm) {
  const rows = suggestionRows.map((r) => r[arm]);
  const mean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const precVals = suggestionRows.map((r) => r[arm].precisionAt3);
  const recVals = suggestionRows.map((r) => r[arm].recallAt3);
  return {
    meanPrecisionAt3: Number(mean("precisionAt3").toFixed(4)),
    meanRecallAt3: Number(mean("recallAt3").toFixed(4)),
    meanIrrelevantRate: Number(mean("irrelevantRate").toFixed(4)),
    meanDuplicateRate: Number(mean("duplicateRate").toFixed(4)),
    meanMalformedRate: Number(mean("malformedRate").toFixed(4)),
    precisionCI: bootstrapCI(precVals),
    recallCI: bootstrapCI(recVals),
    totalHits: rows.reduce((s, r) => s + r.hits, 0),
    totalSlots: rows.length * K,
  };
}
results.quickSuggestionsRelevance = {
  suite: "8 study-kit drafts; baseline is current core/src/analyze.ts analyzeRules() findings and questions; treatment is draft-map top-3 ranked missing leaves",
  cutoff: K,
  baseline: aggregateSuggestion("baseline"),
  treatment: aggregateSuggestion("treatment"),
  perDraft: suggestionRows,
};

// ---- Deep review questions accuracy (2 recorded QA partial drafts) ----
const deepRows = [];
for (const d of draftsDoc.drafts.filter((x) => x.state === "partial")) {
  const gaps = goldGaps(d.id);
  const forbidden = goldDoc.drafts[d.id]?.forbiddenQuestionTargets ?? [];
  const baselineQuestions = recorded.deep[d.id]?.questions ?? [];
  const seededTargets = goldDoc.drafts[d.id]?.baselineDeepTargets ?? [];
  if (seededTargets.length !== baselineQuestions.length) {
    throw new Error(`deep target mismatch for ${d.id}: ${seededTargets.length} vs ${baselineQuestions.length}`);
  }
  const baselineTargets = seededTargets.map(canonicalTarget);
  const treatmentTargets = cleanMaps[d.id].missing.slice(0, K).map((m) => m.leaf);
  deepRows.push({
    draftId: d.id, task: d.task, goldGaps: gaps,
    baseline: evalTargets(baselineTargets, gaps, forbidden),
    treatment: evalTargets(treatmentTargets, gaps, forbidden),
    baselineQuestions: baselineQuestions.map((q, i) => ({ question: q.question, target: baselineTargets[i] })),
    treatmentQuestions: treatmentTargets.map((t) => ({ question: `What should the draft state for ${t}?`, target: t })),
  });
}
function aggregateDeep(arm) {
  const rows = deepRows.map((r) => r[arm]);
  const mean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  return {
    meanPrecisionAt3: Number(mean("precisionAt3").toFixed(4)),
    meanRecallAt3: Number(mean("recallAt3").toFixed(4)),
    meanIrrelevantRate: Number(mean("irrelevantRate").toFixed(4)),
    meanForbiddenRate: Number(mean("forbiddenRate").toFixed(4)),
    hits: rows.reduce((s, r) => s + r.hits, 0),
    slots: rows.length * K,
  };
}
results.deepQuestionsAccuracy = {
  suite: "2 recorded QA deep-v7 reviews (A-start, B-start); treatment is mock questions from draft-map top-3 ranked missing leaves",
  cutoff: K,
  baseline: aggregateDeep("baseline"),
  treatment: aggregateDeep("treatment"),
  perDraft: deepRows,
};

// ---- Improved prompt specificity delta ----
const specificityRows = [];
for (const taskId of ["A", "B"]) {
  const partialId = `${taskId}-partial`;
  const enhancedId = `${taskId}-enhanced`;
  const partialDraft = draftsDoc.drafts.find((d) => d.id === partialId).draft;
  const enhancedPrompt = recorded.enhanced[enhancedId];
  const baseStart = factCoverage(partialDraft, taskId);
  const baseEnd = factCoverage(enhancedPrompt, taskId);
  const triggerLeaves = new Set(goldDoc.tasks[taskId].specificityTriggerLeaves.map(normalize));
  const map = cleanMaps[partialId];
  const triggered = map.missing.some((m) => triggerLeaves.has(normalize(m.leaf)));
  const treatmentPrompt = triggered ? `${partialDraft}\n\n${goldDoc.tasks[taskId].answerParagraph}` : partialDraft;
  const treatEnd = factCoverage(treatmentPrompt, taskId);
  specificityRows.push({
    task: taskId, partialId, enhancedId,
    baselineStart: baseStart, baselineEnd: baseEnd,
    baselineDelta: Number((baseEnd.ratio - baseStart.ratio).toFixed(4)),
    treatmentTriggered: triggered,
    treatmentStart: baseStart, treatmentEnd: treatEnd,
    treatmentDelta: Number((treatEnd.ratio - baseStart.ratio).toFixed(4)),
    treatmentMissingTop3: map.missing.slice(0, 3).map((m) => m.leaf),
  });
}
results.improvedPromptSpecificity = {
  suite: "2 seeded task pairs (A-partial/A-enhanced, B-partial/B-enhanced); baseline is recorded QA enhanced prompt; treatment is a mock improvement that appends the seeded answer paragraph when the draft map reports a trigger missing leaf",
  baselineMeanDelta: Number((specificityRows.reduce((s, r) => s + r.baselineDelta, 0) / specificityRows.length).toFixed(4)),
  treatmentMeanDelta: Number((specificityRows.reduce((s, r) => s + r.treatmentDelta, 0) / specificityRows.length).toFixed(4)),
  rows: specificityRows,
};

// ---- Error injection stress block ----
const stressRows = [];
const cleanByDraft = new Map();
for (const d of draftsDoc.drafts) {
  const map = cleanMaps[d.id];
  const gaps = goldGaps(d.id);
  const score = scoreMetrics([map.tops], [goldTop(d.id).tops]);
  const sug = evalTargets(map.missing.slice(0, K).map((m) => m.leaf), gaps);
  cleanByDraft.set(d.id, { map, gaps, sug, score });
}
for (const d of draftsDoc.drafts) {
  for (const mode of ["detail_swap", "part_drop", "threshold_noise", "false_present"]) {
    for (const seed of [1, 2, 3]) {
      const clean = cleanByDraft.get(d.id);
      const perturbed = perturbDraftMap(clean.map, mode, seed);
      const gaps = clean.gaps;
      const sug = evalTargets(perturbed.missing.slice(0, K).map((m) => m.leaf), gaps);
      const score = scoreMetrics([perturbed.tops], [goldTop(d.id).tops]);
      const specificityTriggered = (() => {
        if (d.state !== "partial") return null;
        const triggers = new Set(goldDoc.tasks[d.task].specificityTriggerLeaves.map(normalize));
        return perturbed.missing.some((m) => triggers.has(normalize(m.leaf)));
      })();
      stressRows.push({
        draftId: d.id, task: d.task, state: d.state, mode, seed,
        suggestionPrecisionAt3: sug.precisionAt3,
        suggestionRecallAt3: sug.recallAt3,
        scoreTopAccuracy: score.topPairAccuracy,
        cleanSuggestionPrecisionAt3: clean.sug.precisionAt3,
        cleanSuggestionRecallAt3: clean.sug.recallAt3,
        cleanScoreTopAccuracy: clean.score.topPairAccuracy,
        specificityTriggered,
      });
    }
  }
}
const modes = ["detail_swap", "part_drop", "threshold_noise", "false_present"];
const stressSummary = modes.map((mode) => {
  const rows = stressRows.filter((r) => r.mode === mode);
  const mean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const cleanMean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const cleanSugP = rows.reduce((s, r) => s + r.cleanSuggestionPrecisionAt3, 0) / rows.length;
  const cleanSugR = rows.reduce((s, r) => s + r.cleanSuggestionRecallAt3, 0) / rows.length;
  const cleanScore = rows.reduce((s, r) => s + r.cleanScoreTopAccuracy, 0) / rows.length;
  const sugP = mean("suggestionPrecisionAt3");
  const sugR = mean("suggestionRecallAt3");
  const scoreAcc = mean("scoreTopAccuracy");
  const relDrop = (clean, stressed) => (clean > 0 ? Math.max(0, (clean - stressed) / clean) : 0);
  const drops = {
    suggestionPrecision: relDrop(cleanSugP, sugP),
    suggestionRecall: relDrop(cleanSugR, sugR),
    scoreTopAccuracy: relDrop(cleanScore, scoreAcc),
  };
  return {
    mode, rows: rows.length,
    meanSuggestionPrecisionAt3: Number(sugP.toFixed(4)),
    meanSuggestionRecallAt3: Number(sugR.toFixed(4)),
    meanScoreTopAccuracy: Number(scoreAcc.toFixed(4)),
    cleanSuggestionPrecisionAt3: Number(cleanSugP.toFixed(4)),
    cleanSuggestionRecallAt3: Number(cleanSugR.toFixed(4)),
    cleanScoreTopAccuracy: Number(cleanScore.toFixed(4)),
    relativeDrops: Object.fromEntries(Object.entries(drops).map(([k, v]) => [k, Number(v.toFixed(4))])),
    maxRelativeDrop: Number(Math.max(...Object.values(drops)).toFixed(4)),
    passedThreshold: Math.max(...Object.values(drops)) <= CLAIMED_THRESHOLD,
  };
});
results.stressBlock = {
  rows: stressRows.length,
  perMode: stressSummary,
  rowsRaw: stressRows,
};

// ---- Trigger simulation ----
const triggerScenarios = [];
function runScenario(name, description, build) {
  const scenario = { name, description, ...build() };
  triggerScenarios.push(scenario);
  return scenario;
}
function freshTrigger(policy = {}) {
  return createTriggerState(policy);
}
function applyEdit(state, text, now) {
  return stepTrigger(state, { type: "edit", text, now });
}
function applyWait(state, now) {
  return stepTrigger(state, { type: "wait", now });
}
function finish(state, effect, now) {
  const map = { promptHash: effect.promptHash, note: "mock map" };
  return stepTrigger(state, { type: "runFinished", runId: effect.runId, promptHash: effect.promptHash, map });
}

{
  // 1. one-word negation below delta
  let s = freshTrigger();
  const base = "Show the full product list in the shop search results today";
  ({ state: s } = applyEdit(s, base, 0));
  let first = applyWait(s, 800);
  s = first.state;
  if (first.effect) ({ state: s } = finish(s, first.effect));
  const freshBeforeEdit = isFresh(s);
  const negated = "Do not show the full product list in the shop search results today";
  s = applyEdit(s, negated, 1000).state;
  const staleNow = !isFresh(s);
  const effectAfter = applyWait(s, 5000).effect;
  triggerScenarios.push({
    name: "one-word-negation-below-delta",
    description: "A one-word negation changes meaning with a 2-word delta below minWordDelta=3.",
    freshBeforeEdit,
    staleAfterEdit: staleNow,
    pendingAfterEdit: s.pending,
    runStartedAfterWait: effectAfter?.type === "startRun",
    counters: s.counters,
  });
}
{
  // 2. delay-run and rapid coalescing
  let s = freshTrigger();
  const text = "Show the full product list in the shop search results today";
  s = applyEdit(s, text, 0).state;
  const noEarly = applyWait(s, 799).effect === null;
  const started = applyWait(s, 800);
  const oneRun = started.effect?.type === "startRun";
  s = started.state;
  if (started.effect) s = finish(s, started.effect).state;
  triggerScenarios.push({
    name: "fixed-delay-run",
    description: "A qualifying edit schedules one run only after the fixed delay.",
    noRunBeforeDelay: noEarly,
    runAtDelay: oneRun,
    freshAfterFinish: isFresh(s),
    counters: s.counters,
  });
}
{
  // 3. edit during in-flight run -> stale discard, next run publishes
  let s = freshTrigger();
  const t1 = "Show the full product list in the shop search results today";
  s = applyEdit(s, t1, 0).state;
  const start = applyWait(s, 800);
  s = start.state;
  const t2 = "Show the full product list in the shop search results today and keep sorted by popularity";
  s = applyEdit(s, t2, 900).state;
  const staleFinish = finish(s, start.effect);
  s = staleFinish.state;
  const staleDiscards = s.counters.staleDiscards;
  const noStaleDelivery = s.delivered === null;
  const next = applyWait(s, 1700);
  let secondRun = next.effect?.type === "startRun";
  s = next.state;
  if (next.effect) s = finish(s, next.effect).state;
  triggerScenarios.push({
    name: "edit-during-flight",
    description: "Edit while the first run is in flight discards the stale result and schedules a fresh run.",
    staleDiscards,
    noStaleDelivery,
    secondRun,
    freshAtEnd: isFresh(s),
    counters: s.counters,
  });
}
{
  // 4. revert below delta cancels pending and restores freshness
  let s = freshTrigger();
  const base = "Show the full product list in the shop search results today";
  s = applyEdit(s, base, 0).state;
  let st = applyWait(s, 800); s = st.state; if (st.effect) s = finish(s, st.effect).state;
  const edited = base + " please";
  s = applyEdit(s, edited, 1000).state;
  s = applyEdit(s, base, 1100).state;
  const noRun = applyWait(s, 3000).effect === null;
  triggerScenarios.push({
    name: "revert-cancels-pending",
    description: "Returning to the delivered text cancels a pending run and restores freshness.",
    pendingNull: s.pending === null,
    noRun,
    fresh: isFresh(s),
    counters: s.counters,
  });
}
{
  // 5. rapid edits coalesce into one run
  let s = freshTrigger();
  s = applyEdit(s, "Show the full product list", 0).state;
  s = applyEdit(s, "Show the full product list in the shop", 200).state;
  s = applyEdit(s, "Show the full product list in the shop search results", 400).state;
  const early = applyWait(s, 800).effect === null;
  const due = applyWait(s, 1200);
  triggerScenarios.push({
    name: "rapid-edits-coalesce",
    description: "Rapid edits reset the fixed-delay timer and coalesce into one run.",
    noRunAtOldDeadline: early,
    oneRunAtLastDeadline: due.effect?.type === "startRun",
    runs: s.counters.runs + (due.effect ? 1 : 0),
  });
}
{
  // 6. dispose clears all state
  let s = freshTrigger();
  const t = "Show the full product list in the shop search results today";
  s = applyEdit(s, t, 0).state;
  let st = applyWait(s, 800); s = st.state; if (st.effect) s = finish(s, st.effect).state;
  s = stepTrigger(s, { type: "dispose" }).state;
  const disposedBlocks = applyEdit(s, "another draft with enough words added", 1000).state.disposed === true;
  triggerScenarios.push({
    name: "dispose-clears-lifecycle",
    description: "Dispose clears delivered state, pending work and ignores later events.",
    deliveredCleared: s.delivered === null,
    currentTextCleared: s.currentText === "",
    disposedBlocks,
  });
}
results.triggerSimulation = {
  policy: DEFAULT_TRIGGER_POLICY,
  scenarios: triggerScenarios,
  staleDeliveriesObserved: triggerScenarios.reduce((sum, row) => sum + (row.noStaleDelivery === false ? 1 : 0), 0),
  staleEditsAfterDelivered: triggerScenarios.reduce((s, r) => s + (r.counters?.staleEditsAfterDelivered ?? 0), 0),
};

// ---- Lifecycle, provider usage and complexity inventory ----
const providerStats = provider.stats();
const inputTokens = providerStats.inputTokens;
const outputTokens = providerStats.outputTokens;
const providerCalls = providerStats.calls;
results.provider = {
  variant: VARIANT,
  repeats: REPEATS,
  modelId: provider.modelId,
  questionSetVersion: provider.questionSetVersion,
  questionSetHash: provider.questionSetHash,
  endpoint: ENDPOINT,
  leafPresentThreshold: engine.policy.leafPresentThreshold,
  leafThresholdSource: calibratedPolicy ? (VARIANT === "calibrated-40" ? "leafThresholds40" : "leafThresholds47") : "default",
  applicabilityThresholds: calibratedPolicy && VARIANT === "calibrated-47" ? calibratedPolicy.applicabilityThresholds : null,
  calls: providerCalls,
  failures: providerStats.failures,
  inputTokens,
  outputTokens,
  totalLatencyMs: providerStats.totalLatencyMs,
  meanLatencyMs: providerCalls ? Number((providerStats.totalLatencyMs / providerCalls).toFixed(1)) : null,
  estimatedInputCostUsd: {
    standardRate: Number((inputTokens * 0.042 / 1e6).toFixed(6)),
    promoRateThrough20261231: Number((inputTokens * 0.021 / 1e6).toFixed(6)),
  },
  pricing: "TypeSafe docs 2026-12-23: $0.042 per million input tokens; $0.021 promotional rate through 2026-12-31 UTC; output tokens free.",
};
const beforeDispose = engine.stats();
engine.dispose();
const afterDispose = engine.stats();
const providerAfterDispose = provider.stats();
let disposeBlocksFurtherRuns = false;
try {
  await engine.analyzeDraft("disposed draft should not run");
} catch (error) {
  disposeBlocksFurtherRuns = /disposed/.test(String(error?.message));
}
results.lifecycle = {
  beforeDispose,
  afterDispose,
  providerBeforeDispose: providerStats,
  providerAfterDispose,
  retainedDraftText: 0,
  retainedLeafVectors: 0,
  retainedPartVectors: 0,
  providerDisposed: providerAfterDispose.disposed === true,
  disposeBlocksFurtherRuns,
};
const protoPkg = loadJson(resolve(HERE, "../package.json"));
results.complexity = {
  directDependencies: Object.keys(protoPkg.dependencies ?? {}),
  prototypeDir: resolve(HERE, ".."),
  dependencyTreeBytes: dirSizeBytes(resolve(HERE, "../node_modules")),
  draftMapModuleBytes: statSync(resolve(HERE, "../draft-map.mjs")).size,
  providerModuleBytes: statSync(resolve(HERE, "../typesafe.mjs")).size,
  evalHarnessBytes: statSync(join(HERE, "run-eval.mjs")).size,
  calibratedPolicyBytes: calibratedPolicy ? statSync(POLICY_PATH).size : null,
  engineStats: beforeDispose,
  providerStats,
};

// ---- Gate evaluation ----
const baseSug = results.quickSuggestionsRelevance.baseline;
const treatSug = results.quickSuggestionsRelevance.treatment;
const baseScore = results.quickScoreAccuracy.baselineRecorded;
const treatScore = results.quickScoreAccuracy.treatment;
const baseDeep = results.deepQuestionsAccuracy.baseline;
const treatDeep = results.deepQuestionsAccuracy.treatment;
const baseSpec = results.improvedPromptSpecificity.baselineMeanDelta;
const treatSpec = results.improvedPromptSpecificity.treatmentMeanDelta;
const maxStressDrop = Math.max(...stressSummary.map((m) => m.maxRelativeDrop));
results.gate = {
  checks: {
    quickSuggestionsBeatOrMatch: treatSug.meanPrecisionAt3 >= baseSug.meanPrecisionAt3 && treatSug.meanRecallAt3 >= baseSug.meanRecallAt3,
    quickScoreBeatOrMatch: treatScore.topPairAccuracy >= baseScore.topPairAccuracy && treatScore.weightedScoreMAE <= baseScore.weightedScoreMAE,
    deepQuestionsBeatOrMatch: treatDeep.meanPrecisionAt3 >= baseDeep.meanPrecisionAt3 && treatDeep.meanRecallAt3 >= baseDeep.meanRecallAt3,
    improvedSpecificityBeatOrMatch: treatSpec >= baseSpec,
    stressWithin20Percent: maxStressDrop <= CLAIMED_THRESHOLD,
    noStaleDeliveries: results.triggerSimulation.staleDeliveriesObserved === 0,
  },
  dependencyRecorded: {
    directDependencies: Object.keys(protoPkg.dependencies ?? {}),
    note: "Zero package dependencies. Remaining runtime risk is the external TypeSafe API; failures fail closed and are not part of the four-criterion gate.",
  },
  pass: null,
};
results.gate.pass = Object.values(results.gate.checks).every(Boolean);

const resultsFile = OUTPUT_FILE;
writeFileSync(resultsFile, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify({
  resultsFile,
  variant: VARIANT,
  repeats: REPEATS,
  provider: results.provider,
  quickScoreAccuracy: {
    suite: results.quickScoreAccuracy.suite,
    baseline: results.quickScoreAccuracy.baselineRecorded.perTop,
    treatment: results.quickScoreAccuracy.treatment.perTop,
    baselineWeightedMAE: baseScore.weightedScoreMAE,
    treatmentWeightedMAE: treatScore.weightedScoreMAE,
    topPairAccuracy: treatScore.topPairAccuracy,
    baselineTopPairAccuracy: baseScore.topPairAccuracy,
    selfDerivedTreatment: results.quickScoreAccuracy.selfDerived.treatment.topPairCorrect,
    all15Treatment: results.quickScoreAccuracy.all15.treatment.topPairCorrect,
  },
  quickSuggestions: { baseline: baseSug, treatment: treatSug },
  deepQuestions: { baseline: baseDeep, treatment: treatDeep },
  specificity: { baseline: baseSpec, treatment: treatSpec },
  stress: stressSummary,
  gate: results.gate,
}, null, 2));
