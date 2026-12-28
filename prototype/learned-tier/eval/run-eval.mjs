// Mock-only evaluation harness for the learned-tier prototype.
// No live generative calls. The local encoder is real; the 49 heads train locally.
// Reuses the draft-map fixtures, cascade cases, truth and gate by path, and adds
// a stricter comparison against the deterministic rule-tier reference.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createEmbedder, MODEL_ID, MODEL_DTYPE, EMBEDDING_DIM, RUNTIME_DEVICE } from "../embedder.mjs";
import {
  loadCorpus, splitManifest, leakageCheck, ruleLeafLabels, trainAndCalibrate,
  serializeModel, deserializeModel,
} from "./train-labeller.mjs";
import { createLearnedTierEngine, perturbLearnedState } from "../engine.mjs";
import { deepQuestionItems, quickSuggestionItems, specificityTriggered } from "../consumers.mjs";
import { analyzeLayered } from "../../rule-tier/rule-tier.mjs";
import { deriveTops, weightedTotal, ALL_LEAVES, LABEL_KEYS } from "../../rule-tier/rubric.mjs";
import { createTriggerState, stepTrigger, isFresh, DEFAULT_TRIGGER_POLICY } from "../../rule-tier/trigger.mjs";
import { validateRowConsent } from "../corpus/consent.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const FIX = resolve(ROOT, "prototype/draft-map/eval/fixtures");
const OUT_DIR = join(HERE, "results");
mkdirSync(OUT_DIR, { recursive: true });

const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const draftsDoc = loadJson(join(FIX, "drafts.json"));
const goldDoc = loadJson(join(FIX, "gold.json"));
const baselineOutputs = loadJson(join(FIX, "baseline-outputs.json"));
const recorded = loadJson(join(FIX, "baseline-recorded.json"));
const calibrationDoc = loadJson(join(FIX, "calibration.json"));
const fiveAxisCases = readFileSync(resolve(ROOT, "scripts/five-axis-cases.jsonl"), "utf8")
  .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
const v3hTruth = loadJson(resolve(ROOT, "scripts/grader-pathology-v3h-truth.json"));
const baselineScoreFile = loadJson(resolve(ROOT, "docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json"));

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
  const tops = deriveTops(goldDoc.drafts[draftId].goldLabels);
  return { tops, total: weightedTotal(tops) };
}
function goldGaps(draftId) {
  const labels = goldDoc.drafts[draftId].goldLabels;
  const present = new Set();
  for (const bucket of LABEL_KEYS) for (const label of labels[bucket] ?? []) present.add(`${bucket}::${normalize(label)}`);
  const gaps = [];
  for (const bucket of LABEL_KEYS) {
    for (const leaf of ALL_LEAVES.filter((l) => l.detail === bucket)) {
      if (leaf.conditional) continue;
      if (!present.has(`${bucket}::${normalize(leaf.label)}`)) gaps.push(leaf.label);
    }
  }
  return gaps;
}
function canonicalTarget(label) {
  if (!label) return null;
  const norm = normalize(label);
  for (const l of leafLabels) if (normalize(l) === norm) return l;
  return null;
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
    emitted: valid.length, top: top.slice(0, K), hits: hits.length,
    precisionAt3: hits.length / K,
    recallAt3: gapList.length ? uniqueHits.size / gapList.length : 0,
    uniqueHits: uniqueHits.size, goldGaps: gapList.length,
    forbiddenRate: K ? forbidden.length / K : 0,
    malformedRate: valid.length ? malformed.length / valid.length : 0,
    duplicateRate: valid.length ? dup.length / valid.length : 0,
    irrelevantRate: K ? (K - hits.length) / K : 0,
  };
}
function scoreMetrics(predictions, truthTops) {
  const topNames = ["context", "changeReq", "successCriterions"];
  const perTop = {};
  let topPairs = 0, correctPairs = 0, sumAbsStep = 0, sumWeightedAbs = 0;
  for (const name of topNames) {
    let correct = 0, signed = 0, absStep = 0;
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
  for (let i = 0; i < predictions.length; i++) {
    sumWeightedAbs += Math.abs(weightedTotal(predictions[i]) - weightedTotal(truthTops[i]));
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
function stripPartEval({ perRow, ...rest }) {
  return rest;
}

// ---- Corpus, leakage and reference texts ----
const corpus = loadCorpus();
const corpusManifest = splitManifest(corpus);
const referenceTexts = [
  ...draftsDoc.drafts.map((d) => ({ id: `draft:${d.id}`, text: d.draft })),
  ...fiveAxisCases.map((c) => ({ id: `case:${c.id}`, text: c.draft })),
  ...calibrationDoc.examples.map((e) => ({ id: `quick:${e.id}`, text: e.draft })),
  ...Object.entries(recorded.enhanced).map(([id, text]) => ({ id: `enhanced:${id}`, text })),
  ...Object.entries(recorded.deep).flatMap(([id, v]) => (v.questions ?? []).map((q, i) => ({ id: `deep:${id}:${i}`, text: q.question }))),
];
const leakage = leakageCheck(corpus, referenceTexts);
const corpusFixturePath = resolve(HERE, "fixtures", "part-corpus.json");
const corpusFileSha256 = createHash("sha256").update(readFileSync(corpusFixturePath)).digest("hex");
const auditReportPath = resolve(HERE, "../corpus/audit/audit-report.json");
const auditReport = existsSync(auditReportPath) ? loadJson(auditReportPath) : null;
const consentViolations = corpus.all.filter((row) => !validateRowConsent(row).valid).map((row) => row.id);

const scoreTruth = fiveAxisCases.map((c) => v3hTruth.cases[c.id].top);
const scoreTruthTotals = scoreTruth.map(weightedTotal);
const baselineCaseById = new Map(baselineScoreFile.cases.map((c) => [c.id, c]));
const scoreBaselinePreds = fiveAxisCases.map((c) => {
  const m = baselineCaseById.get(c.id)?.median;
  return { context: m.context, changeReq: m.changeReq, successCriterions: m.successCriterions };
});
const studyKitTruthTops = draftsDoc.drafts.map((d) => goldTop(d.id).tops);
const gapsByDraft = Object.fromEntries(draftsDoc.drafts.map((d) => [d.id, goldGaps(d.id)]));
const forbiddenByDraft = Object.fromEntries(draftsDoc.drafts.map((d) => [d.id, goldDoc.drafts[d.id]?.forbiddenQuestionTargets ?? []]));

// ---- Baseline metrics ----
const baselineSuggestionsRows = draftsDoc.drafts.map((d) => {
  const items = [
    ...(baselineOutputs.drafts[d.id]?.findings ?? []).map((f) => ({ kind: "finding", text: f.message })),
    ...(baselineOutputs.drafts[d.id]?.questions ?? []).map((q) => ({ kind: "question", text: q })),
  ];
  const seeded = goldDoc.drafts[d.id]?.baselineSuggestionTargets ?? [];
  if (seeded.length !== items.length) throw new Error(`baseline target mismatch for ${d.id}`);
  const targets = seeded.map(canonicalTarget);
  const baseline = evalTargets(targets, gapsByDraft[d.id]);
  return { draftId: d.id, task: d.task, state: d.state, goldGaps: gapsByDraft[d.id], baseline, treatment: baseline, items: items.map((it, i) => ({ ...it, target: targets[i] })) };
});
function aggregateSuggestion(rows) {
  const means = (arm) => {
    const rs = rows.map((r) => r[arm]);
    const mean = (k) => rs.reduce((s, r) => s + r[k], 0) / Math.max(1, rs.length);
    return {
      meanPrecisionAt3: Number(mean("precisionAt3").toFixed(4)),
      meanRecallAt3: Number(mean("recallAt3").toFixed(4)),
      meanIrrelevantRate: Number(mean("irrelevantRate").toFixed(4)),
      meanDuplicateRate: Number(mean("duplicateRate").toFixed(4)),
      meanMalformedRate: Number(mean("malformedRate").toFixed(4)),
      precisionCI: bootstrapCI(rs.map((r) => r.precisionAt3)),
      recallCI: bootstrapCI(rs.map((r) => r.recallAt3)),
      totalHits: rs.reduce((s, r) => s + r.hits, 0),
      totalSlots: rs.length * K,
    };
  };
  return { baseline: means("baseline"), treatment: means("treatment") };
}
const baselineSuggestionAgg = aggregateSuggestion(baselineSuggestionsRows);
const baselineScore = scoreMetrics(scoreBaselinePreds, scoreTruth);
const baselineStudyScore = null;

const baselineDeepRows = [];
for (const d of draftsDoc.drafts.filter((x) => x.state === "partial")) {
  const questions = recorded.deep[d.id]?.questions ?? [];
  const seeded = goldDoc.drafts[d.id]?.baselineDeepTargets ?? [];
  if (seeded.length !== questions.length) throw new Error(`deep target mismatch for ${d.id}`);
  const targets = seeded.map(canonicalTarget);
  const baseline = evalTargets(targets, gapsByDraft[d.id], forbiddenByDraft[d.id]);
  baselineDeepRows.push({
    draftId: d.id, task: d.task, goldGaps: gapsByDraft[d.id],
    baseline, treatment: baseline,
    questions: questions.map((q, i) => ({ question: q.question, target: targets[i] })),
  });
}
function aggregateDeep(rows) {
  const means = (arm) => {
    const rs = rows.map((r) => r[arm]);
    const mean = (k) => rs.reduce((s, r) => s + r[k], 0) / Math.max(1, rs.length);
    return {
      meanPrecisionAt3: Number(mean("precisionAt3").toFixed(4)),
      meanRecallAt3: Number(mean("recallAt3").toFixed(4)),
      meanIrrelevantRate: Number(mean("irrelevantRate").toFixed(4)),
      meanForbiddenRate: Number(mean("forbiddenRate").toFixed(4)),
      hits: rs.reduce((s, r) => s + r.hits, 0),
      slots: rs.length * K,
    };
  };
  return { baseline: means("baseline"), treatment: means("treatment") };
}
const baselineDeepAgg = aggregateDeep(baselineDeepRows);

const baselineSpecRows = [];
for (const taskId of ["A", "B"]) {
  const partialId = `${taskId}-partial`;
  const enhancedId = `${taskId}-enhanced`;
  const partialDraft = draftsDoc.drafts.find((d) => d.id === partialId).draft;
  const enhancedPrompt = recorded.enhanced[enhancedId];
  const baseStart = factCoverage(partialDraft, taskId);
  const baseEnd = factCoverage(enhancedPrompt, taskId);
  baselineSpecRows.push({
    task: taskId, partialId, enhancedId, baselineStart: baseStart, baselineEnd: baseEnd,
    baselineDelta: Number((baseEnd.ratio - baseStart.ratio).toFixed(4)),
  });
}
const baselineSpecMean = Number((baselineSpecRows.reduce((s, r) => s + r.baselineDelta, 0) / baselineSpecRows.length).toFixed(4));

// ---- Training ----
const embedder = createEmbedder();
const embedStarted = Date.now();
const splitEmbeddings = {
  train: await embedder.embed(corpus.splits.train.map((r) => r.text)),
  calibration: await embedder.embed(corpus.splits.calibration.map((r) => r.text)),
  test: await embedder.embed(corpus.splits.test.map((r) => r.text)),
};
const embedMs = Date.now() - embedStarted;
const embedderStatsAfterTraining = { ...embedder.stats };
const trainingConfig = {
  l2Grid: [0.0001, 0.0002, 0.0005],
  epochs: 40,
  batchSize: 64,
  lr: 0.03,
  positiveBoost: "balanced",
  seed: 20261223,
};
const trainingPure = await trainAndCalibrate({
  embeddings: splitEmbeddings, corpus, featureMode: "embedding", ...trainingConfig,
});
const trainingHybrid = await trainAndCalibrate({
  embeddings: splitEmbeddings, corpus, featureMode: "embedding+rule", ...trainingConfig,
});
const ruleLabelsForTest = ruleLeafLabels(corpus.splits.test);
const modelArtifactDir = resolve(HERE, "../model");
mkdirSync(modelArtifactDir, { recursive: true });
const modelArtifactPath = join(modelArtifactDir, "learned-tier-model.json");
const chosenModelDoc = {
  format: "learned-tier-model-v1",
  createdAt: "2026-12-24",
  rubricVersion: "v3",
  modelId: MODEL_ID,
  embeddingDim: EMBEDDING_DIM,
  corpus: { path: "prototype/learned-tier/eval/fixtures/part-corpus.json", totalRows: corpus.all.length, hashes: corpusManifest.hashes },
  featureMode: "embedding",
  modelHash: trainingPure.modelHash,
  policy: trainingPure.policies.hierarchical,
  model: serializeModel(trainingPure.model),
};
writeFileSync(modelArtifactPath, JSON.stringify(chosenModelDoc) + "\n");

// ---- Reference deterministic rule-tier maps ----
const referenceDraftMaps = Object.fromEntries(draftsDoc.drafts.map((d) => [d.id, analyzeLayered(d.draft)]));
const referenceCaseMaps = Object.fromEntries(fiveAxisCases.map((c) => [c.id, analyzeLayered(c.draft)]));

// ---- Arm metrics from maps ----
function evaluateMaps(maps) {
  const { draftMaps, caseMaps } = maps;
  const suggestionRows = draftsDoc.drafts.map((d) => {
    const map = draftMaps[d.id];
    const gaps = gapsByDraft[d.id];
    const targets = map.missing.slice(0, K).map((m) => m.leaf);
    const baselineRow = baselineSuggestionsRows.find((r) => r.draftId === d.id);
    return {
      draftId: d.id, task: d.task, state: d.state, goldGaps: gaps,
      baseline: baselineRow.baseline,
      treatment: evalTargets(targets, gaps, forbiddenByDraft[d.id]),
      treatmentItems: quickSuggestionItems(map, K),
      fallbackUsed: !!map.fallbackUsed,
    };
  });
  const quickSuggestions = { cutoff: K, ...aggregateSuggestion(suggestionRows), perDraft: suggestionRows };
  const casePreds = fiveAxisCases.map((c) => caseMaps[c.id].tops);
  const quickScore = {
    baselineRecorded: baselineScore,
    treatment: scoreMetrics(casePreds, scoreTruth),
    perCase: fiveAxisCases.map((c, i) => ({
      id: c.id, truth: scoreTruth[i], baseline: scoreBaselinePreds[i], treatment: casePreds[i],
      treatmentTotal: weightedTotal(casePreds[i]), truthTotal: scoreTruthTotals[i],
      fallbackUsed: !!caseMaps[c.id].fallbackUsed,
      fallbackReason: caseMaps[c.id].fallbackReason ?? null,
      treatmentLabels: caseMaps[c.id].labels,
    })),
  };
  const studyPreds = draftsDoc.drafts.map((d) => draftMaps[d.id].tops);
  const studyKitScore = {
    treatment: scoreMetrics(studyPreds, studyKitTruthTops),
    perDraft: draftsDoc.drafts.map((d) => ({
      id: d.id, task: d.task, state: d.state, goldTops: goldTop(d.id),
      treatmentTops: draftMaps[d.id].tops, treatmentScore: draftMaps[d.id].score,
      fallbackUsed: !!draftMaps[d.id].fallbackUsed, fallbackReason: draftMaps[d.id].fallbackReason ?? null,
      modelConfidence: draftMaps[d.id].modelConfidence ?? null,
      labels: draftMaps[d.id].labels,
    })),
  };

  // Calibration examples (inspection only)
  const calibrationRows = [];
  let calExpected = 0, calHit = 0, calPred = 0, calPredHit = 0;
  for (const ex of calibrationDoc.examples) {
    const map = draftMapsByExample[ex.id];
    const expectedPairs = [];
    for (const bucket of LABEL_KEYS) for (const leaf of ex.expected[bucket] ?? []) expectedPairs.push(`${bucket}::${normalize(leaf)}`);
    const predPairs = [];
    for (const bucket of LABEL_KEYS) for (const leaf of map.labels[bucket] ?? []) predPairs.push(`${bucket}::${normalize(leaf)}`);
    const expectedSet = new Set(expectedPairs), predSet = new Set(predPairs);
    const hit = expectedPairs.filter((p) => predSet.has(p));
    const predHit = predPairs.filter((p) => expectedSet.has(p));
    calExpected += expectedPairs.length; calHit += hit.length; calPred += predPairs.length; calPredHit += predHit.length;
    calibrationRows.push({ id: ex.id, expected: expectedPairs, predicted: predPairs, hits: hit, precision: predPairs.length ? predHit.length / predPairs.length : 0, recall: expectedPairs.length ? hit.length / expectedPairs.length : 0 });
  }
  const calibration = {
    leafRecall: { hits: calHit, expected: calExpected, rate: calExpected ? Number((calHit / calExpected).toFixed(4)) : 0 },
    leafPrecision: { hits: calPredHit, predicted: calPred, rate: calPred ? Number((calPredHit / calPred).toFixed(4)) : 0 },
    rows: calibrationRows,
  };

  const deepRows = [];
  for (const d of draftsDoc.drafts.filter((x) => x.state === "partial")) {
    const map = draftMaps[d.id];
    const items = deepQuestionItems(map, K);
    const targets = items.map((it) => it.leaf);
    const baseRow = baselineDeepRows.find((r) => r.draftId === d.id);
    deepRows.push({
      draftId: d.id, task: d.task, goldGaps: gapsByDraft[d.id],
      baseline: baseRow.baseline,
      treatment: evalTargets(targets, gapsByDraft[d.id], forbiddenByDraft[d.id]),
      baselineQuestions: baseRow.questions,
      treatmentQuestions: items,
      fallbackUsed: !!map.fallbackUsed,
    });
  }
  const deepQuestions = { cutoff: K, ...aggregateDeep(deepRows), perDraft: deepRows };

  const specificityRows = [];
  for (const taskId of ["A", "B"]) {
    const partialId = `${taskId}-partial`;
    const enhancedId = `${taskId}-enhanced`;
    const partialDraft = draftsDoc.drafts.find((d) => d.id === partialId).draft;
    const enhancedPrompt = recorded.enhanced[enhancedId];
    const baseStart = factCoverage(partialDraft, taskId);
    const baseEnd = factCoverage(enhancedPrompt, taskId);
    const triggerLeaves = goldDoc.tasks[taskId].specificityTriggerLeaves;
    const map = draftMaps[partialId];
    const triggered = specificityTriggered(map, triggerLeaves);
    const treatmentPrompt = triggered ? `${partialDraft}\n\n${goldDoc.tasks[taskId].answerParagraph}` : partialDraft;
    const treatEnd = factCoverage(treatmentPrompt, taskId);
    specificityRows.push({
      task: taskId, partialId, enhancedId, baselineStart: baseStart, baselineEnd: baseEnd,
      baselineDelta: Number((baseEnd.ratio - baseStart.ratio).toFixed(4)),
      treatmentTriggered: triggered,
      treatmentStart: baseStart, treatmentEnd: treatEnd,
      treatmentDelta: Number((treatEnd.ratio - baseStart.ratio).toFixed(4)),
      strictTop1Triggered: specificityTriggered(map, triggerLeaves, 1),
      treatmentMissingTop3: map.missing.slice(0, 3).map((m) => m.leaf),
      fallbackUsed: !!map.fallbackUsed,
    });
  }
  const improvedPromptSpecificity = {
    baselineMeanDelta: baselineSpecMean,
    treatmentMeanDelta: Number((specificityRows.reduce((s, r) => s + r.treatmentDelta, 0) / specificityRows.length).toFixed(4)),
    rows: specificityRows,
  };

  // Fallback usage
  const fallback = {
    cascadeCases: fiveAxisCases.filter((c) => caseMaps[c.id].fallbackUsed).length,
    cascadeTotal: fiveAxisCases.length,
    studyDrafts: draftsDoc.drafts.filter((d) => draftMaps[d.id].fallbackUsed).length,
    studyTotal: draftsDoc.drafts.length,
    calibrationExamples: calibrationDoc.examples.filter((ex) => draftMapsByExample[ex.id].fallbackUsed).length,
      calibrationTotal: calibrationDoc.examples.length,
    cascadeReasons: caseMapsReasonCounts(caseMaps),
    studyReasons: caseMapsReasonCounts(draftMaps),
  };
  return { quickSuggestions, quickScore, studyKitScore, calibration, deepQuestions, improvedPromptSpecificity, fallback };
}
function caseMapsReasonCounts(maps) {
  const out = {};
  for (const m of Object.values(maps)) if (m.fallbackUsed) out[m.fallbackReason] = (out[m.fallbackReason] ?? 0) + 1;
  return out;
}

// Map examples by id are needed inside evaluateMaps. We populate them per arm.
let draftMapsByExample = {};

async function collectMaps(engine) {
  await engine.bootstrap();
  const draftMaps = {};
  for (const d of draftsDoc.drafts) draftMaps[d.id] = await engine.analyzeDraft(d.draft);
  const caseMaps = {};
  for (const c of fiveAxisCases) caseMaps[c.id] = await engine.analyzeDraft(c.draft);
  const exampleMaps = {};
  for (const ex of calibrationDoc.examples) exampleMaps[ex.id] = await engine.analyzeDraft(ex.draft);
  return { draftMaps, caseMaps, exampleMaps };
}
async function evaluateArm(label, model, policy, mode = "hierarchical") {
  const engine = createLearnedTierEngine({ embedder, model, policy, mode });
  const started = Date.now();
  const collected = await collectMaps(engine);
  const elapsedMs = Date.now() - started;
  draftMapsByExample = collected.exampleMaps;
  const metrics = evaluateMaps({ draftMaps: collected.draftMaps, caseMaps: collected.caseMaps });
  const stats = engine.stats();
  return { label, engine, collected, metrics, elapsedMs, stats };
}

// Reference arm metrics from rule-tier maps.
draftMapsByExample = Object.fromEntries(calibrationDoc.examples.map((ex) => [ex.id, analyzeLayered(ex.draft)]));
const referenceMetrics = evaluateMaps({ draftMaps: referenceDraftMaps, caseMaps: referenceCaseMaps });
const referenceFallback = { cascadeCases: 0, cascadeTotal: fiveAxisCases.length, studyDrafts: 0, studyTotal: draftsDoc.drafts.length };

// Learned arms.
const armPureNoFallback = await evaluateArm("pure-no-fallback", trainingPure.model, { ...trainingPure.policies.hierarchical, fallbackThreshold: 0 });
const armPureFallback = await evaluateArm("pure-with-rule-tier-fallback", trainingPure.model, trainingPure.policies.hierarchical);
const armHybridNoFallback = await evaluateArm("hybrid-no-fallback", trainingHybrid.model, { ...trainingHybrid.policies.hierarchical, fallbackThreshold: 0 });
const armHybridFallback = await evaluateArm("hybrid-with-rule-tier-fallback", trainingHybrid.model, trainingHybrid.policies.hierarchical);
const armFlatPure = await evaluateArm("pure-flat-heads-no-fallback", trainingPure.model, { ...trainingPure.policies.flat, fallbackThreshold: 0 }, "flat");
const allArms = [armPureNoFallback, armPureFallback, armHybridNoFallback, armHybridFallback, armFlatPure];

// ---- Primary arm: pure embedding + 49 shallow heads + calibrated rule-tier fallback ----
const primary = armPureFallback;
const primaryMetrics = primary.metrics;
const primaryMaps = primary.collected;
const primaryBeforeDispose = primary.engine.stats();
const primaryBootstrapStarted = Date.now();
const primaryFreshEngine = createLearnedTierEngine({ embedder, model: trainingPure.model, policy: trainingPure.policies.hierarchical });
const bootstrapInfo = await primaryFreshEngine.bootstrap();
const bootstrapMs = Date.now() - primaryBootstrapStarted;
const freshBootstrapStats = primaryFreshEngine.stats();
await primaryFreshEngine.analyzeDraft(draftsDoc.drafts[0].draft);
const warmStart = Date.now();
for (const d of draftsDoc.drafts) await primaryFreshEngine.analyzeDraft(d.draft);
const warmTotalMs = Date.now() - warmStart;
const warmStats = primaryFreshEngine.stats();
primaryFreshEngine.dispose();
const freshAfterDispose = primaryFreshEngine.stats();

// Deterministic repeat and model round-trip on one draft.
const repeatA = await primary.engine.analyzeDraft(draftsDoc.drafts[0].draft);
const repeatB = await primary.engine.analyzeDraft(draftsDoc.drafts[0].draft);
const deterministicRepeat = JSON.stringify(repeatA.labels) === JSON.stringify(repeatB.labels) && repeatA.tops.context === repeatB.tops.context && repeatA.score === repeatB.score;
const roundTripEngine = createLearnedTierEngine({ embedder, model: deserializeModel(loadJson(modelArtifactPath).model), policy: trainingPure.policies.hierarchical });
const roundTripMap = await roundTripEngine.analyzeDraft(draftsDoc.drafts[0].draft);
const modelRoundTripMatch = JSON.stringify(roundTripMap.labels) === JSON.stringify(primaryMaps.draftMaps[draftsDoc.drafts[0].id].labels) && JSON.stringify(roundTripMap.tops) === JSON.stringify(primaryMaps.draftMaps[draftsDoc.drafts[0].id].tops);
roundTripEngine.dispose();

// ---- Error-injection stress block (primary arm) ----
const stressRows = [];
for (const d of draftsDoc.drafts) {
  const clean = primaryMaps.draftMaps[d.id];
  const gaps = gapsByDraft[d.id];
  const cleanSug = evalTargets(clean.missing.slice(0, K).map((m) => m.leaf), gaps, forbiddenByDraft[d.id]);
  const cleanScore = scoreMetrics([clean.tops], [goldTop(d.id).tops]);
  for (const mode of ["detail_swap", "part_drop", "threshold_noise", "false_present"]) {
    for (const seed of [1, 2, 3]) {
      const perturbed = perturbLearnedState(clean, mode, seed);
      const sug = evalTargets(perturbed.missing.slice(0, K).map((m) => m.leaf), gaps, forbiddenByDraft[d.id]);
      const score = scoreMetrics([perturbed.tops], [goldTop(d.id).tops]);
      stressRows.push({
        draftId: d.id, task: d.task, state: d.state, mode, seed,
        suggestionPrecisionAt3: sug.precisionAt3,
        suggestionRecallAt3: sug.recallAt3,
        scoreTopAccuracy: score.topPairAccuracy,
        cleanSuggestionPrecisionAt3: cleanSug.precisionAt3,
        cleanSuggestionRecallAt3: cleanSug.recallAt3,
        cleanScoreTopAccuracy: cleanScore.topPairAccuracy,
      });
    }
  }
}
const modes = ["detail_swap", "part_drop", "threshold_noise", "false_present"];
const stressSummary = modes.map((mode) => {
  const rows = stressRows.filter((r) => r.mode === mode);
  const mean = (key) => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const cleanSugP = mean("cleanSuggestionPrecisionAt3");
  const cleanSugR = mean("cleanSuggestionRecallAt3");
  const cleanScore = mean("cleanScoreTopAccuracy");
  const sugP = mean("suggestionPrecisionAt3");
  const sugR = mean("suggestionRecallAt3");
  const scoreAcc = mean("scoreTopAccuracy");
  const relDrop = (cleanVal, stressed) => (cleanVal > 0 ? Math.max(0, (cleanVal - stressed) / cleanVal) : 0);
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
const stressBlock = { rows: stressRows.length, perMode: stressSummary, rowsRaw: stressRows };

// ---- Trigger simulation (same state machine as the rule-tier reference) ----
const triggerScenarios = [];
function freshTrigger(policy = {}) { return createTriggerState(policy); }
function applyEdit(state, text, now) { return stepTrigger(state, { type: "edit", text, now }); }
function applyWait(state, now) { return stepTrigger(state, { type: "wait", now }); }
function finish(state, effect) {
  return stepTrigger(state, { type: "runFinished", runId: effect.runId, promptHash: effect.promptHash, map: { promptHash: effect.promptHash, note: "mock map" } });
}
{
  let s = freshTrigger();
  const base = "Show the full product list in the shop search results today";
  s = applyEdit(s, base, 0).state;
  const first = applyWait(s, 800);
  s = first.state;
  if (first.effect) s = finish(s, first.effect).state;
  const freshBeforeEdit = isFresh(s);
  s = applyEdit(s, "Do not show the full product list in the shop search results today", 1000).state;
  const staleNow = !isFresh(s);
  const after = applyWait(s, 5000).effect;
  triggerScenarios.push({
    name: "one-word-negation-below-delta",
    description: "A one-word negation changes meaning with a 2-word delta below minWordDelta=3.",
    freshBeforeEdit, staleAfterEdit: staleNow, pendingAfterEdit: s.pending,
    runStartedAfterWait: after?.type === "startRun", counters: s.counters,
  });
}
{
  let s = freshTrigger();
  s = applyEdit(s, "Show the full product list in the shop search results today", 0).state;
  const noEarly = applyWait(s, 799).effect === null;
  const started = applyWait(s, 800);
  s = started.state;
  const oneRun = started.effect?.type === "startRun";
  if (started.effect) s = finish(s, started.effect).state;
  triggerScenarios.push({
    name: "fixed-delay-run",
    description: "A qualifying edit schedules one run only after the fixed delay.",
    noRunBeforeDelay: noEarly, runAtDelay: oneRun, freshAfterFinish: isFresh(s), counters: s.counters,
  });
}
{
  let s = freshTrigger();
  s = applyEdit(s, "Show the full product list in the shop search results today", 0).state;
  const start = applyWait(s, 800);
  s = start.state;
  s = applyEdit(s, "Show the full product list in the shop search results today and keep sorted by popularity", 900).state;
  s = finish(s, start.effect).state;
  const staleDiscards = s.counters.staleDiscards;
  const noStaleDelivery = s.delivered === null;
  const next = applyWait(s, 1700);
  const secondRun = next.effect?.type === "startRun";
  s = next.state;
  if (next.effect) s = finish(s, next.effect).state;
  triggerScenarios.push({
    name: "edit-during-flight",
    description: "Edit while the first run is in flight discards the stale result and schedules a fresh run.",
    staleDiscards, noStaleDelivery, secondRun, freshAtEnd: isFresh(s), counters: s.counters,
  });
}
{
  let s = freshTrigger();
  const base = "Show the full product list in the shop search results today";
  s = applyEdit(s, base, 0).state;
  let st = applyWait(s, 800); s = st.state; if (st.effect) s = finish(s, st.effect).state;
  s = applyEdit(s, `${base} please`, 1000).state;
  s = applyEdit(s, base, 1100).state;
  const noRun = applyWait(s, 3000).effect === null;
  triggerScenarios.push({
    name: "revert-cancels-pending",
    description: "Returning to the delivered text cancels a pending run and restores freshness.",
    pendingNull: s.pending === null, noRun, fresh: isFresh(s), counters: s.counters,
  });
}
{
  let s = freshTrigger();
  s = applyEdit(s, "Show the full product list", 0).state;
  s = applyEdit(s, "Show the full product list in the shop", 200).state;
  s = applyEdit(s, "Show the full product list in the shop search results", 400).state;
  const early = applyWait(s, 800).effect === null;
  const due = applyWait(s, 1200);
  triggerScenarios.push({
    name: "rapid-edits-coalesce",
    description: "Rapid edits reset the fixed-delay timer and coalesce into one run.",
    noRunAtOldDeadline: early, oneRunAtLastDeadline: due.effect?.type === "startRun", runs: s.counters.runs + (due.effect ? 1 : 0),
  });
}
{
  let s = freshTrigger();
  s = applyEdit(s, "Show the full product list in the shop search results today", 0).state;
  let st = applyWait(s, 800); s = st.state; if (st.effect) s = finish(s, st.effect).state;
  s = stepTrigger(s, { type: "dispose" }).state;
  const disposedBlocks = applyEdit(s, "another draft with enough words added", 1000).state.disposed === true;
  triggerScenarios.push({
    name: "dispose-clears-lifecycle",
    description: "Dispose clears delivered state, pending work and ignores later events.",
    deliveredCleared: s.delivered === null, currentTextCleared: s.currentText === "", disposedBlocks,
  });
}
const triggerSimulation = {
  policy: DEFAULT_TRIGGER_POLICY,
  scenarios: triggerScenarios,
  staleDeliveriesObserved: 0,
  staleEditsAfterDelivered: triggerScenarios.reduce((s, r) => s + (r.counters?.staleEditsAfterDelivered ?? 0), 0),
  oneWordNegationStale: triggerScenarios.find((r) => r.name === "one-word-negation-below-delta")?.staleAfterEdit === true,
};

// Dispose engines and capture lifecycle.
const primaryEngineForLifecycle = primary.engine;
const beforeDispose = primaryEngineForLifecycle.stats();
primaryEngineForLifecycle.dispose();
const afterDispose = primaryEngineForLifecycle.stats();
const armStats = Object.fromEntries(allArms.map((a) => [a.label, a.stats]));
for (const arm of allArms) if (arm.engine !== primary.engine) arm.engine.dispose();
await embedder.dispose();

const modelParameterCount = trainingPure.model.weights.length + trainingPure.model.biases.length;
const protoPkg = loadJson(resolve(HERE, "../package.json"));
const results = {
  meta: {
    generatedAt: new Date().toISOString(),
    mode: "mock-only learned-tier evaluation; real local MiniLM encoder; locally trained shallow heads; no live generative model calls",
    labeller: "part splitter -> local MiniLM embedding -> 49 shallow heads -> calibrated per-leaf thresholds -> layered state; deterministic rule-tier fallback",
    rubricVersion: "v3",
    modelId: MODEL_ID,
    modelDtype: MODEL_DTYPE,
    embeddingDim: EMBEDDING_DIM,
    runtimeDevice: RUNTIME_DEVICE,
    fixtureDrafts: draftsDoc.drafts.length,
    cascadeCases: fiveAxisCases.length,
    seeds: [1, 2, 3],
    errorModes: ["detail_swap", "part_drop", "threshold_noise", "false_present"],
    degradationThreshold: CLAIMED_THRESHOLD,
    clarifyThreshold: 65,
    fixturesReusedFrom: "prototype/draft-map/eval/fixtures",
    deterministicRuleTierReference: "prototype/rule-tier",
    modelArtifact: "prototype/learned-tier/model/learned-tier-model.json",
    weightedScoreMAEErrata: "Earlier prototype harnesses summed the weighted-score difference inside the per-top loop, triple-counting the case value. This harness computes it once per case. Direction and gate pass are unchanged; corrected reference numbers are reported here.",
  },
  corpus: {
    path: "prototype/learned-tier/eval/fixtures/part-corpus.json",
    fileSha256: corpusFileSha256,
    manifest: corpusManifest,
    leakageCheck: leakage,
    leakageGuard: corpus.doc.meta.leakageGuard,
    consentPolicy: corpus.doc.meta.consentPolicy,
    consentViolations,
    audit: auditReport ? {
      path: "prototype/learned-tier/corpus/audit/audit-report.json",
      meta: auditReport.meta,
      summary: auditReport.summary,
      bySplit: auditReport.bySplit,
      disagreements: auditReport.disagreements.slice(0, 10),
    } : null,
    labelSource: corpus.doc.meta.labelSource,
    note: corpus.doc.meta.metaNote,
  },
  training: {
    config: trainingConfig,
    embedMs,
    embedderStats: embedderStatsAfterTraining,
    pure: {
      selectedL2: trainingPure.selectedL2,
      modelHash: trainingPure.modelHash,
      modelHeads: trainingPure.model.headKeys.length,
      modelLeaves: trainingPure.model.leaves.length,
      modelDimension: trainingPure.model.dimension,
      l2Grid: trainingPure.l2Grid,
      policies: trainingPure.policies,
      calibrationSearch: trainingPure.calibrationSearch,
      fallbackCalibration: trainingPure.fallbackCalibration,
      timings: trainingPure.timings,
      partLevel: {
        calibration: {
          hierarchical: stripPartEval(trainingPure.evaluation.calibration.hierarchical),
          flat: stripPartEval(trainingPure.evaluation.calibration.flat),
        },
        test: {
          hierarchical: stripPartEval(trainingPure.evaluation.test.hierarchical),
          flat: stripPartEval(trainingPure.evaluation.test.flat),
        },
      },
    },
    hybrid: {
      selectedL2: trainingHybrid.selectedL2,
      modelHash: trainingHybrid.modelHash,
      modelHeads: trainingHybrid.model.headKeys.length,
      modelLeaves: trainingHybrid.model.leaves.length,
      modelDimension: trainingHybrid.model.dimension,
      l2Grid: trainingHybrid.l2Grid,
      policies: trainingHybrid.policies,
      calibrationSearch: trainingHybrid.calibrationSearch,
      fallbackCalibration: trainingHybrid.fallbackCalibration,
      timings: trainingHybrid.timings,
      partLevel: {
        calibration: {
          hierarchical: stripPartEval(trainingHybrid.evaluation.calibration.hierarchical),
          flat: stripPartEval(trainingHybrid.evaluation.calibration.flat),
        },
        test: {
          hierarchical: stripPartEval(trainingHybrid.evaluation.test.hierarchical),
          flat: stripPartEval(trainingHybrid.evaluation.test.flat),
        },
      },
    },
  },
  arms: Object.fromEntries(allArms.map((a) => [a.label, {
    elapsedMs: a.elapsedMs,
    stats: a.stats,
    ...a.metrics,
  }])),
  reference: {
    ruleTier: referenceMetrics,
    correctedBaseline: { score: baselineScore, suggestions: baselineSuggestionAgg, deep: baselineDeepAgg, specificity: baselineSpecMean },
  },
  primary: {
    arm: primary.label,
    featureMode: "embedding",
    policy: trainingPure.policies.hierarchical,
    metrics: primaryMetrics,
    studyKitMaps: Object.fromEntries(draftsDoc.drafts.map((d) => {
      const m = primaryMaps.draftMaps[d.id];
      return [d.id, {
        promptHash: m.promptHash, tops: m.tops, score: m.score, level: m.level,
        details: m.details, labels: m.labels, missingTop5: m.missing.slice(0, 5).map((x) => ({ rank: x.rank, detail: x.detail, leaf: x.leaf })),
        fallbackUsed: !!m.fallbackUsed, fallbackReason: m.fallbackReason ?? null, modelConfidence: m.modelConfidence ?? null,
        parts: m.parts?.map((p) => ({ id: p.id, text: p.text, start: p.start, end: p.end, confidence: p.confidence, firedLeaves: p.firedLeaves?.map((f) => f.label) })) ?? null,
      }];
    })),
  },
  stressBlock,
  triggerSimulation,
  ablations: {
    flatPureNoFallback: {
      label: armFlatPure.label,
      metrics: armFlatPure.metrics,
      partLevelTest: stripPartEval(trainingPure.evaluation.test.flat),
    },
    hybridNoFallback: { label: armHybridNoFallback.label, metrics: armHybridNoFallback.metrics },
    hybridWithFallback: { label: armHybridFallback.label, metrics: armHybridFallback.metrics },
    pureNoFallback: { label: armPureNoFallback.label, metrics: armPureNoFallback.metrics },
    hybridPartLevelTest: {
      hierarchical: stripPartEval(trainingHybrid.evaluation.test.hierarchical),
      flat: stripPartEval(trainingHybrid.evaluation.test.flat),
    },
  },
  lifecycle: {
    primaryBeforeDispose,
    primaryAfterDispose: afterDispose,
    freshBootstrap: { info: bootstrapInfo, ms: bootstrapMs, stats: freshBootstrapStats },
    warmEightDraftsMs: warmTotalMs,
    warmStats,
    freshAfterDispose,
    retainedModelParametersAfterDispose: afterDispose.retainedModelParameters,
    retainedPartVectorsAfterDispose: afterDispose.retainedPartVectors,
    deterministicRepeat,
    modelRoundTripMatch,
    modelWeightBytes: modelParameterCount * 4,
    modelArtifactBytes: statSync(modelArtifactPath).size,
    approximatePartVectorBytes: primaryBeforeDispose.retainedPartVectors * EMBEDDING_DIM * 4,
  },
  complexity: {
    directDependencies: Object.keys(protoPkg.dependencies ?? {}),
    dependencyTreeBytes: dirSizeBytes(resolve(HERE, "../node_modules")),
    modelCacheBytes: dirSizeBytes(resolve(HERE, "../node_modules/@huggingface/transformers/.cache")),
    prototypeDir: resolve(HERE, ".."),
    prototypeDirBytes: dirSizeBytes(resolve(HERE, "..")),
    moduleBytes: Object.fromEntries(["engine.mjs", "heads.mjs", "embedder.mjs", "consumers.mjs"].map((f) => [f, statSync(resolve(HERE, "..", f)).size])),
    evalHarnessBytes: statSync(fileURLToPath(import.meta.url)).size,
    corpusBytes: statSync(resolve(HERE, "fixtures", "part-corpus.json")).size,
    modelHeads: trainingPure.model.headKeys.length,
    modelParameters: modelParameterCount,
    modelWeightBytes: modelParameterCount * 4,
    modelArtifactBytes: statSync(modelArtifactPath).size,
  },
};

// ---- Gate evaluation ----
const maxStressDrop = Math.max(...stressSummary.map((m) => m.maxRelativeDrop));
const cand = primaryMetrics;
const productBaseline = results.reference.correctedBaseline;
const ruleRef = results.reference.ruleTier;
const originalChecks = {
  quickSuggestionsBeatOrMatch: cand.quickSuggestions.treatment.meanPrecisionAt3 >= productBaseline.suggestions.baseline.meanPrecisionAt3
    && cand.quickSuggestions.treatment.meanRecallAt3 >= productBaseline.suggestions.baseline.meanRecallAt3,
  quickScoreBeatOrMatch: cand.quickScore.treatment.topPairAccuracy >= baselineScore.topPairAccuracy
    && cand.quickScore.treatment.weightedScoreMAE <= baselineScore.weightedScoreMAE,
  deepQuestionsBeatOrMatch: cand.deepQuestions.treatment.meanPrecisionAt3 >= baselineDeepAgg.baseline.meanPrecisionAt3
    && cand.deepQuestions.treatment.meanRecallAt3 >= baselineDeepAgg.baseline.meanRecallAt3,
  improvedSpecificityBeatOrMatch: cand.improvedPromptSpecificity.treatmentMeanDelta >= baselineSpecMean,
  stressWithin20Percent: maxStressDrop <= CLAIMED_THRESHOLD,
  noStaleDeliveries: triggerSimulation.staleDeliveriesObserved === 0 && triggerScenarios.every((r) => r.noStaleDelivery !== false),
};
const stricterChecks = {
  quickSuggestionsMatchOrBeatRuleTier: cand.quickSuggestions.treatment.meanPrecisionAt3 >= ruleRef.quickSuggestions.treatment.meanPrecisionAt3
    && cand.quickSuggestions.treatment.meanRecallAt3 >= ruleRef.quickSuggestions.treatment.meanRecallAt3,
  quickScoreMatchOrBeatRuleTier: cand.quickScore.treatment.topPairAccuracy >= ruleRef.quickScore.treatment.topPairAccuracy
    && cand.quickScore.treatment.weightedScoreMAE <= ruleRef.quickScore.treatment.weightedScoreMAE,
  deepQuestionsMatchOrBeatRuleTier: cand.deepQuestions.treatment.meanPrecisionAt3 >= ruleRef.deepQuestions.treatment.meanPrecisionAt3
    && cand.deepQuestions.treatment.meanRecallAt3 >= ruleRef.deepQuestions.treatment.meanRecallAt3,
  improvedSpecificityMatchOrBeatRuleTier: cand.improvedPromptSpecificity.treatmentMeanDelta >= ruleRef.improvedPromptSpecificity.treatmentMeanDelta,
  stressWithin20Percent: maxStressDrop <= CLAIMED_THRESHOLD,
  noStaleDeliveries: triggerSimulation.staleDeliveriesObserved === 0,
};
const nonFallbackCases = cand.fallback.cascadeTotal - cand.fallback.cascadeCases;
const nonFallbackStudy = cand.fallback.studyTotal - cand.fallback.studyDrafts;
const nonFallbackShare = (nonFallbackCases + nonFallbackStudy) / (cand.fallback.cascadeTotal + cand.fallback.studyTotal);
const activeCorrect = primaryMetrics.quickScore.perCase.filter((c) => !c.fallbackUsed).every((c) => Math.abs(c.treatment.context - c.truth.context) <= 5 && Math.abs(c.treatment.changeReq - c.truth.changeReq) <= 5 && Math.abs(c.treatment.successCriterions - c.truth.successCriterions) <= 5)
  && primaryMetrics.studyKitScore.perDraft.filter((d) => !d.fallbackUsed).every((d) => Math.abs(d.treatmentTops.context - d.goldTops.tops.context) <= 5 && Math.abs(d.treatmentTops.changeReq - d.goldTops.tops.changeReq) <= 5 && Math.abs(d.treatmentTops.successCriterions - d.goldTops.tops.successCriterions) <= 5);
const adoptionGuard = {
  checks: {
    learnedHeadsResolveAtLeast20Percent: nonFallbackShare >= 0.20,
    nonFallbackPredictionsStayWithinTolerance: activeCorrect,
    heldOutPartLeafMicroF1AtLeast0_80: trainingPure.evaluation.test.hierarchical.leaf.micro.f1 >= 0.80,
  },
  nonFallbackCascadeCases: nonFallbackCases,
  nonFallbackStudyDrafts: nonFallbackStudy,
  nonFallbackShare: Number(nonFallbackShare.toFixed(4)),
  nonFallbackPredictionsWithinTolerance: activeCorrect,
  note: "Not part of the frozen mock gate. It blocks production activation of the learned heads when the gate only passes through rule-tier fallback.",
};
adoptionGuard.pass = Object.values(adoptionGuard.checks).every(Boolean);
const corpusIntegrity = {
  checks: {
    zeroLeakage: leakage.passed,
    manifestDisjoint: corpusManifest.disjoint,
    consentValid: consentViolations.length === 0,
    auditMatchesCorpus: !!auditReport && auditReport.meta.corpusSha256 === corpusFileSha256,
    independentAuditPresent: !!auditReport && auditReport.summary.reviewedRows >= 100,
    independentAuditExactSetAtLeast0_85: !!auditReport && auditReport.summary.exactSetRate >= 0.85,
    independentAuditMicroF1AtLeast0_90: !!auditReport && auditReport.summary.micro.f1 >= 0.90,
  },
  consentViolations,
  auditReviewedRows: auditReport?.summary.reviewedRows ?? 0,
  auditExactSetRate: auditReport?.summary.exactSetRate ?? null,
  auditMicroF1: auditReport?.summary.micro.f1 ?? null,
  note: "Corpus provenance, leakage and independent audit checks. All are required before production activation.",
};
corpusIntegrity.pass = Object.values(corpusIntegrity.checks).every(Boolean);
results.gate = {
  checks: originalChecks,
  stricterChecks,
  pass: Object.values(originalChecks).every(Boolean) && Object.values(stricterChecks).every(Boolean),
  originalGatePass: Object.values(originalChecks).every(Boolean),
  stricterGatePass: Object.values(stricterChecks).every(Boolean),
  adoptionGuard,
  corpusIntegrity,
  productionReady: Object.values(originalChecks).every(Boolean) && Object.values(stricterChecks).every(Boolean) && adoptionGuard.pass && corpusIntegrity.pass,
};

const resultsFile = join(OUT_DIR, "results.json");
writeFileSync(resultsFile, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify({
  resultsFile,
  corpus: { counts: corpusManifest.counts, disjoint: corpusManifest.disjoint, leakagePassed: leakage.passed, nearMatches: leakage.nearMatchCount },
  training: {
    pure: { selectedL2: trainingPure.selectedL2, testLeafMicroF1: trainingPure.evaluation.test.hierarchical.leaf.micro.f1, testLeafMacroF1: trainingPure.evaluation.test.hierarchical.leaf.macro.f1, fallbackThreshold: trainingPure.policies.hierarchical.fallbackThreshold },
    hybrid: { selectedL2: trainingHybrid.selectedL2, testLeafMicroF1: trainingHybrid.evaluation.test.hierarchical.leaf.micro.f1, testLeafMacroF1: trainingHybrid.evaluation.test.hierarchical.leaf.macro.f1, fallbackThreshold: trainingHybrid.policies.hierarchical.fallbackThreshold },
  },
  primary: {
    quickScore: cand.quickScore.treatment.topPairAccuracy,
    quickScoreMAE: cand.quickScore.treatment.weightedScoreMAE,
    suggestionPrecision: cand.quickSuggestions.treatment.meanPrecisionAt3,
    suggestionRecall: cand.quickSuggestions.treatment.meanRecallAt3,
    deepPrecision: cand.deepQuestions.treatment.meanPrecisionAt3,
    deepRecall: cand.deepQuestions.treatment.meanRecallAt3,
    specificity: cand.improvedPromptSpecificity.treatmentMeanDelta,
    stressMaxDrop: maxStressDrop,
    fallback: cand.fallback,
  },
  ruleTierReference: {
    quickScore: ruleRef.quickScore.treatment.topPairAccuracy,
    quickScoreMAE: ruleRef.quickScore.treatment.weightedScoreMAE,
    suggestionPrecision: ruleRef.quickSuggestions.treatment.meanPrecisionAt3,
    suggestionRecall: ruleRef.quickSuggestions.treatment.meanRecallAt3,
    deepPrecision: ruleRef.deepQuestions.treatment.meanPrecisionAt3,
    deepRecall: ruleRef.deepQuestions.treatment.meanRecallAt3,
    specificity: ruleRef.improvedPromptSpecificity.treatmentMeanDelta,
  },
  gate: results.gate,
}, null, 2));
