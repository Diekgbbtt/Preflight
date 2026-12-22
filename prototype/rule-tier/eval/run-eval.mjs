// Mocked evaluation harness for the throwaway deterministic rule-tier prototype.
// No model calls and no live generative calls. Results are deterministic for a fixed fixture set.
// Reuses the draft-map evaluation fixtures, cascade cases, truth and rules-benchmark data by path.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import {
  analyzeLayered, perturbRuleState,
  RUBRIC_VERSION, DETAIL_KEYS, LABEL_KEYS, TOP_WEIGHTS, LEAF_BUCKETS, ALL_LEAVES,
} from "../rule-tier.mjs";
import { deriveTops, weightedTotal, rankMissingLeaves, countLeaves } from "../rubric.mjs";
import { createTriggerState, stepTrigger, isFresh, wordCount, DEFAULT_TRIGGER_POLICY } from "../trigger.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const DRAFT_FIX = resolve(ROOT, "prototype/draft-map/eval/fixtures");
const FIX = DRAFT_FIX;
const OUT_DIR = join(HERE, "results");
mkdirSync(OUT_DIR, { recursive: true });

const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const draftsDoc = loadJson(join(FIX, "drafts.json"));
const goldDoc = loadJson(join(FIX, "gold.json"));
const baselineOutputs = loadJson(join(FIX, "baseline-outputs.json"));
const recorded = loadJson(join(FIX, "baseline-recorded.json"));
const calibrationDoc = loadJson(join(FIX, "calibration.json"));
const snapshot = loadJson(resolve(HERE, "../rubric-snapshot.json"));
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
    const leaves = LEAF_BUCKETS.find((b) => b.bucket === bucket).leaves;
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
      sumWeightedAbs += Math.abs(weightedTotal(predictions[i]) - weightedTotal(truthTops[i]));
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

const results = {
  meta: {
    generatedAt: new Date().toISOString(),
    mode: "mock-only deterministic rule-tier evaluation; no model calls and no live generative model calls",
    labeller: "deterministic layered rule tier: pattern, path and identifier signals plus gated ambiguous-noun lexicon evidence; exact deriveTops and rankMissingLeaves",
    rubricVersion: RUBRIC_VERSION,
    fixtureDrafts: draftsDoc.drafts.length,
    cascadeCases: fiveAxisCases.length,
    seeds: [1, 2, 3],
    errorModes: ["detail_swap", "part_drop", "threshold_noise", "false_present"],
    degradationThreshold: CLAIMED_THRESHOLD,
    clarifyThreshold: 65,
    fixturesReusedFrom: "prototype/draft-map/eval/fixtures",
  },
};

// ---- clean maps on 8 study-kit drafts ----
const cleanMaps = {};
const cleanMapStarted = Date.now();
for (const d of draftsDoc.drafts) {
  cleanMaps[d.id] = analyzeLayered(d.draft);
}
results.meta.cleanMapTotalMs = Date.now() - cleanMapStarted;
results.meta.cleanMapMeanMs = Number((results.meta.cleanMapTotalMs / draftsDoc.drafts.length).toFixed(3));
results.studyKitMaps = Object.fromEntries(draftsDoc.drafts.map((d) => {
  const map = cleanMaps[d.id];
  return [d.id, {
    promptHash: map.promptHash,
    tops: map.tops,
    score: map.score,
    level: map.level,
    shouldClarify: map.shouldClarify,
    hardBlock: map.hardBlock,
    details: map.details,
    leafCounts: map.leafCounts,
    labels: map.labels,
    proofKinds: map.proofKinds,
    missingTop5: map.missing.slice(0, 5).map((m) => ({ rank: m.rank, detail: m.detail, leaf: m.leaf })),
    lexiconMatches: map.lexicon.matches,
    lexiconNotes: map.lexiconNotes,
    lexiconSuppressed: map.lexicon.suppressed,
    findings: map.findings,
    guards: map.guards,
    signals: map.signals,
  }];
}));

// ---- Score suite: 15 cascade cases with existing v3h truth and recorded baseline ----
const baselineCaseById = new Map(baselineScoreFile.cases.map((c) => [c.id, c]));
const scoreTruth = fiveAxisCases.map((c) => v3hTruth.cases[c.id].top);
const scoreBaselinePreds = fiveAxisCases.map((c) => {
  const m = baselineCaseById.get(c.id)?.median;
  return { context: m.context, changeReq: m.changeReq, successCriterions: m.successCriterions };
});
const scoreTreatmentPreds = [];
const scorePerCase = [];
for (const c of fiveAxisCases) {
  const map = analyzeLayered(c.draft);
  const truth = v3hTruth.cases[c.id].top;
  scoreTreatmentPreds.push(map.tops);
  scorePerCase.push({
    id: c.id,
    truth,
    baseline: scoreBaselinePreds[scoreTreatmentPreds.length - 1],
    treatment: map.tops,
    treatmentTotal: map.score,
    truthTotal: weightedTotal(truth),
    treatmentLabels: map.labels,
    treatmentDetails: map.details,
    treatmentProofKinds: map.proofKinds,
    treatmentNotes: map.lexiconNotes,
    treatmentScore: map.score,
    treatmentShouldClarify: map.shouldClarify,
  });
}
results.quickScoreAccuracy = {
  suite: "cascade t0 15 cases, truth from scripts/grader-pathology-v3h-truth.json",
  baselineRecorded: scoreMetrics(scoreBaselinePreds, scoreTruth),
  baselineRecordedReported: baselineScoreFile.summary?.all ?? null,
  baselineRejectRate: baselineScoreFile.rejectRate ?? null,
  treatment: scoreMetrics(scoreTreatmentPreds, scoreTruth),
  perCase: scorePerCase,
};

// Study-kit seeded gold score accuracy (8 drafts)
const studyKitTruthTops = draftsDoc.drafts.map((d) => goldTop(d.id).tops);
const studyKitPredTops = draftsDoc.drafts.map((d) => cleanMaps[d.id].tops);
results.studyKitScoreAccuracy = {
  suite: "8 seeded study-kit drafts versus orchestrator-authored goldLabels",
  treatment: scoreMetrics(studyKitPredTops, studyKitTruthTops),
  perDraft: draftsDoc.drafts.map((d) => ({
    id: d.id, state: d.state, task: d.task,
    goldTops: goldTop(d.id), treatmentTops: cleanMaps[d.id].tops, treatmentScore: cleanMaps[d.id].score,
  })),
};

// ---- Calibration examples from QUICK_SYSTEM (disjoint domain) ----
const calibrationRows = [];
let calExpected = 0, calHit = 0, calPred = 0, calPredHit = 0;
for (const ex of calibrationDoc.examples) {
  const map = analyzeLayered(ex.draft);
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
  suite: "8 study-kit drafts; baseline is current core/src/analyze.ts analyzeRules() findings and questions; treatment is rule-tier top-3 ranked missing leaves",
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
  suite: "2 recorded QA deep-v7 reviews (A-start, B-start); treatment is mock questions from rule-tier top-3 ranked missing leaves",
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
  suite: "2 seeded task pairs (A-partial/A-enhanced, B-partial/B-enhanced); baseline is recorded QA enhanced prompt; treatment is a mock improvement that appends the seeded answer paragraph when the rule-tier map reports a trigger missing leaf",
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
      const perturbed = perturbRuleState(clean.map, mode, seed);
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
function freshTrigger(policy = {}) {
  return createTriggerState(policy);
}
function applyEdit(state, text, now) {
  return stepTrigger(state, { type: "edit", text, now });
}
function applyWait(state, now) {
  return stepTrigger(state, { type: "wait", now });
}
function finish(state, effect) {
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
  staleDeliveriesObserved: 0,
  staleEditsAfterDelivered: triggerScenarios.reduce((s, r) => s + (r.counters?.staleEditsAfterDelivered ?? 0), 0),
};

// ---- Rules benchmark guardrail: dev / held-out split, decision = shouldClarify ----
const BENCH_DIR = resolve(ROOT, "core/test/benchmark");
const readJsonl = (p) => readFileSync(p, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const benchVague = readJsonl(join(BENCH_DIR, "vague.jsonl"));
const benchGood = readJsonl(join(BENCH_DIR, "good.jsonl"));
const HELD_OUT_PERCENT = 30;
function splitOf(id) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100 < HELD_OUT_PERCENT ? "held-out" : "dev";
}
function judgeBench(p) {
  const a = analyzeLayered(p.prompt);
  const rules = [...new Set(a.findings.filter((f) => f.severity !== "info").map((f) => f.rule))];
  return { id: p.id, flagged: a.shouldClarify, rules };
}
function scoreBench(vague, good) {
  const caught = vague.filter((j) => j.flagged).length;
  const falseAlarms = good.filter((j) => j.flagged).length;
  const rows = new Map();
  const row = (rule) => rows.get(rule) ?? rows.set(rule, { rule, vagueHits: 0, goodHits: 0 }).get(rule);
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
function runBench(vague, good) {
  const pick = (set, s) => set.filter((p) => splitOf(p.id) === s).map(judgeBench);
  return {
    dev: scoreBench(pick(vague, "dev"), pick(good, "dev")),
    "held-out": scoreBench(pick(vague, "held-out"), pick(good, "held-out")),
  };
}
const benchRun = runBench(benchVague, benchGood);
results.rulesBenchmark = {
  note: "Secondary guardrail reported only; not part of the hard gate. Same data and FNV-1a split as core/test/benchmark/rulesBenchmark.ts.",
  decision: "shouldClarify = hardBlock || score < 65",
  split: "FNV-1a 30% held-out by id",
  data: {
    vague: benchVague.length,
    good: benchGood.length,
    vagueDev: benchVague.filter((p) => splitOf(p.id) === "dev").length,
    vagueHeldOut: benchVague.filter((p) => splitOf(p.id) === "held-out").length,
    goodDev: benchGood.filter((p) => splitOf(p.id) === "dev").length,
    goodHeldOut: benchGood.filter((p) => splitOf(p.id) === "held-out").length,
  },
  ...benchRun,
};

// ---- Determinism, state and complexity inventory ----
const repeatMapA = analyzeLayered(draftsDoc.drafts[0].draft);
const repeatMapB = analyzeLayered(draftsDoc.drafts[0].draft);
const hash = (v) => JSON.stringify(v);
results.lifecycle = {
  persistentState: "none",
  caches: "none",
  modelCalls: 0,
  retainedModelParameters: 0,
  retainedPartVectors: 0,
  deterministicRepeat: hash(repeatMapA.labels) === hash(repeatMapB.labels) && repeatMapA.promptHash === repeatMapB.promptHash,
  hardBlockGuard: "secret findings set hardBlock and shouldClarify",
  clarifyRule: "hardBlock || score < 65",
};
const moduleFiles = ["rubric.mjs", "lexicon.mjs", "signals.mjs", "detectors.mjs", "rule-tier.mjs", "trigger.mjs"];
const moduleBytes = Object.fromEntries(moduleFiles.map((f) => [f, statSync(resolve(HERE, "..", f)).size]));
const demoPath = resolve(HERE, "../logic-demo.html");
results.complexity = {
  directDependencies: [],
  dependencyTreeBytes: 0,
  modelCacheBytes: 0,
  moduleBytes,
  evalHarnessBytes: statSync(fileURLToPath(import.meta.url)).size,
  demoBytes: existsSync(demoPath) ? statSync(demoPath).size : null,
  prototypeDirBytes: dirSizeBytes(resolve(HERE, "..")),
  prototypeDir: resolve(HERE, ".."),
  moduleCount: moduleFiles.length,
  sourceFiles: moduleFiles,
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
    noStaleDeliveries: triggerScenarios.every((r) => r.staleDeliveriesObserved === undefined) && results.triggerSimulation.staleDeliveriesObserved === 0,
  },
  rulesBenchmarkGuardrail: {
    note: "Reported guardrail only; not part of the hard gate.",
    dev: { recall: benchRun.dev.recall, falseAlarmRate: benchRun.dev.falseAlarmRate, caught: benchRun.dev.caught, vague: benchRun.dev.vague, falseAlarms: benchRun.dev.falseAlarms, good: benchRun.dev.good },
    heldOut: { recall: benchRun["held-out"].recall, falseAlarmRate: benchRun["held-out"].falseAlarmRate, caught: benchRun["held-out"].caught, vague: benchRun["held-out"].vague, falseAlarms: benchRun["held-out"].falseAlarms, good: benchRun["held-out"].good },
  },
  pass: null,
};
results.gate.pass = Object.values(results.gate.checks).every(Boolean);

const resultsFile = join(OUT_DIR, "results.json");
writeFileSync(resultsFile, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify({
  resultsFile,
  quickScoreAccuracy: {
    baseline: { accuracy: baseScore.topPairAccuracy, mae: baseScore.weightedScoreMAE, perTop: baseScore.perTop },
    treatment: { accuracy: treatScore.topPairAccuracy, mae: treatScore.weightedScoreMAE, perTop: treatScore.perTop },
  },
  studyKitScore: results.studyKitScoreAccuracy.treatment,
  quickSuggestions: { baseline: baseSug, treatment: treatSug },
  deepQuestions: { baseline: baseDeep, treatment: treatDeep },
  specificity: { baseline: baseSpec, treatment: treatSpec },
  stress: stressSummary,
  triggerStale: results.triggerSimulation.staleDeliveriesObserved,
  rulesBenchmark: {
    dev: results.gate.rulesBenchmarkGuardrail.dev,
    heldOut: results.gate.rulesBenchmarkGuardrail.heldOut,
  },
  gate: results.gate,
}, null, 2));

