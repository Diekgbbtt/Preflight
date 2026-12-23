// Fallback-boundary stress analysis for the learned-tier prototype.
// Read-only over the frozen corpus, model artifact and evaluation fixtures.
// No training, no live generative model calls, no production wiring.
// Run from the repository root:
//   node prototype/learned-tier/eval/stress-boundary.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createEmbedder } from "../embedder.mjs";
import { deserializeModel } from "./train-labeller.mjs";
import { createLearnedTierEngine } from "../engine.mjs";
import { analyzeLayered } from "../../rule-tier/rule-tier.mjs";
import { deriveTops, weightedTotal, ALL_LEAVES, LABEL_KEYS, emptyLabels } from "../../rule-tier/rubric.mjs";
import { detectLeaves } from "../../rule-tier/detectors.mjs";
import {
  augmentFeatureVector, scorePartWithFeatures, partConfidence, LEAF_SPEC_BY_LABEL,
} from "../heads.mjs";
import { specificityTriggered } from "../consumers.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const FIX = resolve(ROOT, "prototype/draft-map/eval/fixtures");
const CORPUS_PATH = join(HERE, "fixtures/part-corpus.json");
const MODEL_PATH = join(HERE, "../model/learned-tier-model.json");
const OUT_DIR = join(HERE, "results");
mkdirSync(OUT_DIR, { recursive: true });

const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const round = (x, d = 4) => Number(Number(x).toFixed(d));
const SEED = 20261223;

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function bootstrapDiffStat(n, stat, { B = 2000, seed = SEED } = {}) {
  const rng = mulberry32(seed);
  const stats = [];
  for (let b = 0; b < B; b++) {
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = Math.floor(rng() * n);
    stats.push(stat(idx));
  }
  stats.sort((a, b) => a - b);
  return [round(stats[Math.floor(0.025 * B)]), round(stats[Math.floor(0.975 * B)])];
}

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }
function sum(xs) { return xs.reduce((a, b) => a + b, 0); }

function labelsObjectFromSet(labelSet) {
  const labels = Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
  for (const label of labelSet) {
    const spec = LEAF_SPEC_BY_LABEL.get(label);
    if (!spec) throw new Error(`unknown label: ${label}`);
    labels[spec.detail].push(label);
  }
  return labels;
}

function leafSetFromMap(map) {
  const out = new Set();
  for (const bucket of LABEL_KEYS) for (const label of map.labels?.[bucket] ?? []) out.add(label);
  return out;
}

function ruleLeafSet(text) {
  const labels = detectLeaves(text).labels;
  const out = new Set();
  for (const bucket of LABEL_KEYS) for (const label of labels?.[bucket] ?? []) out.add(label);
  return out;
}

function labelCounts(predSet, goldSet) {
  let tp = 0, fp = 0, fn = 0;
  for (const l of predSet) { if (goldSet.has(l)) tp++; else fp++; }
  for (const l of goldSet) if (!predSet.has(l)) fn++;
  return { tp, fp, fn };
}

function microFromCounts(c) {
  const p = c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : 0;
  const r = c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : 0;
  const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
  return { precision: p, recall: r, f1 };
}

function leafMetrics(predSets, goldSets) {
  const per = new Map(ALL_LEAVES.map((l) => [l.label, { tp: 0, fp: 0, fn: 0 }]));
  let TP = 0, FP = 0, FN = 0, exactRows = 0;
  for (let i = 0; i < goldSets.length; i++) {
    const pred = predSets[i];
    const gold = goldSets[i];
    let exact = pred.size === gold.size;
    if (exact) for (const l of pred) if (!gold.has(l)) exact = false;
    if (exact) exactRows++;
    for (const l of gold) {
      if (pred.has(l)) { TP++; per.get(l).tp++; }
      else { FN++; per.get(l).fn++; }
    }
    for (const l of pred) {
      if (!gold.has(l)) { FP++; per.get(l).fp++; }
    }
  }
  let f1sum = 0, supported = 0;
  for (const { tp, fp, fn } of per.values()) {
    if (tp + fn === 0) continue;
    const p = tp + fp > 0 ? tp / (tp + fp) : 0;
    const r = tp / (tp + fn);
    f1sum += p + r > 0 ? (2 * p * r) / (p + r) : 0;
    supported++;
  }
  const micro = microFromCounts({ tp: TP, fp: FP, fn: FN });
  return {
    micro: { tp: TP, fp: FP, fn: FN, precision: round(micro.precision), recall: round(micro.recall), f1: round(micro.f1) },
    macroF1: round(supported ? f1sum / supported : 0),
    exactRows,
    exactRate: round(goldSets.length ? exactRows / goldSets.length : 0),
  };
}

function evalTargets(targets, gapList, forbiddenList = []) {
  const canon = new Map(ALL_LEAVES.map((l) => [l.label.toLowerCase(), l.label]));
  const norm = (s) => String(s).trim().toLowerCase();
  const gapSet = new Set(gapList.map(norm));
  const forbiddenSet = new Set(forbiddenList.map(norm));
  const valid = targets.slice(0, 3).map((t) => canon.get(norm(t)) ?? null);
  const hits = valid.filter((t) => t && gapSet.has(norm(t)));
  const uniqueHits = new Set(hits.map(norm));
  const forbidden = valid.filter((t) => t && forbiddenSet.has(norm(t)));
  const malformed = valid.filter((t) => !t);
  return {
    hits: hits.length,
    precisionAt3: hits.length / 3,
    recallAt3: gapList.length ? uniqueHits.size / gapList.length : 0,
    forbiddenRate: forbidden.length / 3,
    malformedRate: valid.length ? malformed.length / valid.length : 0,
  };
}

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
  return !(!all.length && !any.length);
}
function factCoverage(text, taskId, tasks) {
  const facts = tasks[taskId].facts;
  const matched = facts.filter((f) => matchesFact(text, f));
  return { matched: matched.length, total: facts.length, ratio: matched.length / facts.length };
}

function goldTop(draftId, goldDoc) {
  const tops = deriveTops(goldDoc.drafts[draftId].goldLabels);
  return { tops, total: weightedTotal(tops) };
}
function goldGaps(draftId, goldDoc) {
  const labels = goldDoc.drafts[draftId].goldLabels;
  const present = new Set();
  const norm = (s) => String(s).trim().toLowerCase();
  for (const bucket of LABEL_KEYS) for (const label of labels[bucket] ?? []) present.add(`${bucket}::${norm(label)}`);
  const gaps = [];
  for (const bucket of LABEL_KEYS) {
    for (const leaf of ALL_LEAVES.filter((l) => l.detail === bucket)) {
      if (leaf.conditional) continue;
      if (!present.has(`${bucket}::${norm(leaf.label)}`)) gaps.push(leaf.label);
    }
  }
  return gaps;
}

function scoreMetricBag(items, getMap) {
  let topPairs = 0, correctPairs = 0, allWithin = 0, exactTops = 0, weightedAbs = 0, stepAbs = 0;
  for (const item of items) {
    const pred = getMap(item).tops;
    const truth = item.truthTops;
    let allOk = true, exact = true;
    for (const k of ["context", "changeReq", "successCriterions"]) {
      const ok = Math.abs(pred[k] - truth[k]) <= 5;
      if (ok) correctPairs++; else allOk = false;
      if (pred[k] !== truth[k]) exact = false;
      topPairs++;
      stepAbs += Math.abs(pred[k] - truth[k]) / 5;
    }
    if (allOk) allWithin++;
    if (exact) exactTops++;
    weightedAbs += Math.abs(weightedTotal(pred) - weightedTotal(truth));
  }
  return {
    n: items.length,
    topPairAccuracy: round(topPairs ? correctPairs / topPairs : 0),
    allTopsWithinRate: round(items.length ? allWithin / items.length : 0),
    exactTopsRate: round(items.length ? exactTops / items.length : 0),
    weightedScoreMAE: round(items.length ? weightedAbs / items.length : 0),
    meanAbsoluteStepError: round(topPairs ? stepAbs / topPairs : 0),
  };
}

function unitWeightedError(map, truthTops) {
  return Math.abs(weightedTotal(map.tops) - weightedTotal(truthTops));
}
function unitTopWithin(map, truthTops) {
  return ["context", "changeReq", "successCriterions"].every((k) => Math.abs(map.tops[k] - truthTops[k]) <= 5);
}

function winTieLoss(gatedItems, getGated, getRule, truthOf) {
  let wins = 0, ties = 0, losses = 0;
  let topWins = 0, topTies = 0, topLosses = 0;
  for (const item of gatedItems) {
    const truth = truthOf(item);
    const g = unitWeightedError(getGated(item), truth);
    const r = unitWeightedError(getRule(item), truth);
    if (g < r - 1e-9) wins++; else if (g > r + 1e-9) losses++; else ties++;
    const gTop = unitTopWithin(getGated(item), truth);
    const rTop = unitTopWithin(getRule(item), truth);
    if (gTop && !rTop) topWins++; else if (!gTop && rTop) topLosses++; else topTies++;
  }
  return { wins, ties, losses, topWins, topTies, topLosses };
}

// ---- Load frozen artifacts ----
const artifact = loadJson(MODEL_PATH);
const model = deserializeModel(artifact.model);
const policy = artifact.policy;
const corpus = loadJson(CORPUS_PATH);
const draftsDoc = loadJson(join(FIX, "drafts.json"));
const goldDoc = loadJson(join(FIX, "gold.json"));
const fiveAxisCases = readFileSync(resolve(ROOT, "scripts/five-axis-cases.jsonl"), "utf8")
  .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
const v3hTruth = loadJson(resolve(ROOT, "scripts/grader-pathology-v3h-truth.json"));
const tasks = goldDoc.tasks;
const gapsByDraft = Object.fromEntries(draftsDoc.drafts.map((d) => [d.id, goldGaps(d.id, goldDoc)]));
const forbiddenByDraft = Object.fromEntries(draftsDoc.drafts.map((d) => [d.id, goldDoc.drafts[d.id]?.forbiddenQuestionTargets ?? []]));

const embedder = createEmbedder();
const learnedEngine = createLearnedTierEngine({ embedder, model, policy: { ...policy, fallbackThreshold: 0 } });
await learnedEngine.bootstrap();

// ---- Eval-fixture learned and rule maps ----
const evalUnits = [];
for (const c of fiveAxisCases) {
  const ruleMap = analyzeLayered(c.draft);
  const learnedMap = await learnedEngine.analyzeDraft(c.draft);
  evalUnits.push({
    id: `case:${c.id}`, shortId: c.id, kind: "cascade", text: c.draft,
    truthTops: v3hTruth.cases[c.id].top, ruleMap, learnedMap,
    confidence: learnedMap.modelConfidence ?? 0,
  });
}
for (const d of draftsDoc.drafts) {
  const ruleMap = analyzeLayered(d.draft);
  const learnedMap = await learnedEngine.analyzeDraft(d.draft);
  evalUnits.push({
    id: `study:${d.id}`, shortId: d.id, kind: "study", draftId: d.id, text: d.draft,
    truthTops: deriveTops(goldDoc.drafts[d.id].goldLabels), ruleMap, learnedMap,
    confidence: learnedMap.modelConfidence ?? 0,
  });
}

function studyAuxMetrics(getMap) {
  const draftMap = new Map();
  for (const item of evalUnits.filter((u) => u.kind === "study")) draftMap.set(item.draftId, getMap(item));
  const suggestionRows = draftsDoc.drafts.map((d) => {
    const map = draftMap.get(d.id);
    const targets = map.missing.slice(0, 3).map((m) => m.leaf);
    return evalTargets(targets, gapsByDraft[d.id], forbiddenByDraft[d.id]);
  });
  const suggestionPrecision = mean(suggestionRows.map((r) => r.precisionAt3));
  const suggestionRecall = mean(suggestionRows.map((r) => r.recallAt3));
  const deepRows = draftsDoc.drafts.filter((d) => d.state === "partial").map((d) => {
    const map = draftMap.get(d.id);
    const targets = map.missing.slice(0, 3).map((m) => m.leaf);
    return evalTargets(targets, gapsByDraft[d.id], forbiddenByDraft[d.id]);
  });
  const deepPrecision = mean(deepRows.map((r) => r.precisionAt3));
  const deepRecall = mean(deepRows.map((r) => r.recallAt3));
  const specRows = [];
  for (const taskId of ["A", "B"]) {
    const partial = draftsDoc.drafts.find((d) => d.id === `${taskId}-partial`);
    const map = draftMap.get(partial.id);
    const start = factCoverage(partial.draft, taskId, tasks);
    const triggered = specificityTriggered(map, tasks[taskId].specificityTriggerLeaves);
    const prompt = triggered ? `${partial.draft}\n\n${tasks[taskId].answerParagraph}` : partial.draft;
    const end = factCoverage(prompt, taskId, tasks);
    specRows.push({ triggered, delta: end.ratio - start.ratio });
  }
  return {
    suggestions: {
      meanPrecisionAt3: round(suggestionPrecision),
      meanRecallAt3: round(suggestionRecall),
      hits: suggestionRows.reduce((s, r) => s + r.hits, 0),
      slots: suggestionRows.length * 3,
    },
    deep: {
      meanPrecisionAt3: round(deepPrecision),
      meanRecallAt3: round(deepRecall),
      hits: deepRows.reduce((s, r) => s + r.hits, 0),
      slots: deepRows.length * 3,
    },
    specificity: {
      meanDelta: round(mean(specRows.map((r) => r.delta))),
      triggeredCount: specRows.filter((r) => r.triggered).length,
    },
  };
}

function armMetrics(getMap) {
  const cascadeItems = evalUnits.filter((u) => u.kind === "cascade");
  const studyItems = evalUnits.filter((u) => u.kind === "study");
  const studyGold = studyItems.map((u) => leafSetFromMap({ labels: goldDoc.drafts[u.draftId].goldLabels }));
  const studyPred = studyItems.map((u) => leafSetFromMap(getMap(u)));
  return {
    cascadeScore: scoreMetricBag(cascadeItems, getMap),
    studyScore: scoreMetricBag(studyItems, getMap),
    combinedScore: scoreMetricBag(evalUnits, getMap),
    studyLeaf: leafMetrics(studyPred, studyGold),
    studyAux: studyAuxMetrics(getMap),
  };
}

function selectionGetter(threshold) {
  return (unit) => {
    if (threshold <= 0) return unit.learnedMap;
    return unit.confidence < threshold ? unit.ruleMap : unit.learnedMap;
  };
}

const ruleGetter = (u) => u.ruleMap;
const ruleMetrics = armMetrics(ruleGetter);
const learnedMetrics = armMetrics((u) => u.learnedMap);
const calibratedMetrics = armMetrics(selectionGetter(policy.fallbackThreshold));

// Oracle selector by weighted score error on the unit; ties prefer the rule tier.
let oracleMapById = new Map();
for (const unit of evalUnits) {
  const ruleErr = unitWeightedError(unit.ruleMap, unit.truthTops);
  const learnedErr = unitWeightedError(unit.learnedMap, unit.truthTops);
  oracleMapById.set(unit.id, learnedErr < ruleErr - 1e-9 ? unit.learnedMap : unit.ruleMap);
}
const oracleMetrics = armMetrics((u) => oracleMapById.get(u.id));

const thresholdGrid = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99];
const sweep = thresholdGrid.map((threshold) => {
  const getter = selectionGetter(threshold);
  const used = evalUnits.filter((u) => threshold <= 0 || u.confidence >= threshold);
  const metrics = armMetrics(getter);
  const wtl = winTieLoss(evalUnits, getter, ruleGetter, (u) => u.truthTops);
  const wtlUsed = winTieLoss(used, getter, ruleGetter, (u) => u.truthTops);
  return {
    threshold,
    nonFallbackCount: used.length,
    nonFallbackShare: round(used.length / evalUnits.length),
    cascadeAllTopsWithinRate: metrics.cascadeScore.allTopsWithinRate,
    cascadeTopPairAccuracy: metrics.cascadeScore.topPairAccuracy,
    cascadeWeightedScoreMAE: metrics.cascadeScore.weightedScoreMAE,
    studyAllTopsWithinRate: metrics.studyScore.allTopsWithinRate,
    studyWeightedScoreMAE: metrics.studyScore.weightedScoreMAE,
    combinedAllTopsWithinRate: metrics.combinedScore.allTopsWithinRate,
    combinedExactTopsRate: metrics.combinedScore.exactTopsRate,
    combinedWeightedScoreMAE: metrics.combinedScore.weightedScoreMAE,
    suggestionsPrecisionAt3: metrics.studyAux.suggestions.meanPrecisionAt3,
    suggestionsRecallAt3: metrics.studyAux.suggestions.meanRecallAt3,
    deepPrecisionAt3: metrics.studyAux.deep.meanPrecisionAt3,
    deepRecallAt3: metrics.studyAux.deep.meanRecallAt3,
    specificityDelta: metrics.studyAux.specificity.meanDelta,
    deltaVsRule: {
      combinedAllTopsWithinRate: round(metrics.combinedScore.allTopsWithinRate - ruleMetrics.combinedScore.allTopsWithinRate),
      combinedWeightedScoreMAE: round(metrics.combinedScore.weightedScoreMAE - ruleMetrics.combinedScore.weightedScoreMAE),
      cascadeWeightedScoreMAE: round(metrics.cascadeScore.weightedScoreMAE - ruleMetrics.cascadeScore.weightedScoreMAE),
      studySuggestionsPrecisionAt3: round(metrics.studyAux.suggestions.meanPrecisionAt3 - ruleMetrics.studyAux.suggestions.meanPrecisionAt3),
      studySuggestionsRecallAt3: round(metrics.studyAux.suggestions.meanRecallAt3 - ruleMetrics.studyAux.suggestions.meanRecallAt3),
      deepPrecisionAt3: round(metrics.studyAux.deep.meanPrecisionAt3 - ruleMetrics.studyAux.deep.meanPrecisionAt3),
      deepRecallAt3: round(metrics.studyAux.deep.meanRecallAt3 - ruleMetrics.studyAux.deep.meanRecallAt3),
      specificityDelta: round(metrics.studyAux.specificity.meanDelta - ruleMetrics.studyAux.specificity.meanDelta),
    },
    winTieLossAll: wtl,
    winTieLossUsedOnly: wtlUsed,
    nonFallbackIds: used.map((u) => u.id),
  };
});

// Paired bootstrap on eval units: calibrated learned-plus-fallback versus rule tier.
function evalDiffBootstrap(metricKey, getMapA, getMapB, subset = evalUnits) {
  const n = subset.length;
  return bootstrapDiffStat(n, (idx) => {
    const sample = idx.map((i) => subset[i]);
    const a = scoreMetricBag(sample, getMapA);
    const b = scoreMetricBag(sample, getMapB);
    return round(a[metricKey] - b[metricKey]);
  });
}
const primaryGateGetter = selectionGetter(policy.fallbackThreshold);
const evalPairedBootstrap = {
  calibratedVsRule: {
    weightedScoreMAE: evalDiffBootstrap("weightedScoreMAE", primaryGateGetter, ruleGetter),
    allTopsWithinRate: evalDiffBootstrap("allTopsWithinRate", primaryGateGetter, ruleGetter),
    cascadeSubsetMAE: evalDiffBootstrap("weightedScoreMAE", primaryGateGetter, ruleGetter, evalUnits.filter((u) => u.kind === "cascade")),
    studySubsetMAE: evalDiffBootstrap("weightedScoreMAE", primaryGateGetter, ruleGetter, evalUnits.filter((u) => u.kind === "study")),
  },
  learnedOnlyVsRule: {
    weightedScoreMAE: evalDiffBootstrap("weightedScoreMAE", (u) => u.learnedMap, ruleGetter),
    allTopsWithinRate: evalDiffBootstrap("allTopsWithinRate", (u) => u.learnedMap, ruleGetter),
  },
  oracleVsRule: {
    weightedScoreMAE: evalDiffBootstrap("weightedScoreMAE", (u) => oracleMapById.get(u.id), ruleGetter),
    allTopsWithinRate: evalDiffBootstrap("allTopsWithinRate", (u) => oracleMapById.get(u.id), ruleGetter),
  },
};

const nearBoundary = evalUnits
  .map((u) => ({
    id: u.id, kind: u.kind, confidence: round(u.confidence),
    ruleError: round(unitWeightedError(u.ruleMap, u.truthTops)),
    learnedError: round(unitWeightedError(u.learnedMap, u.truthTops)),
    ruleTops: u.ruleMap.tops,
    learnedTops: u.learnedMap.tops,
    truthTops: u.truthTops,
    ruleTopWithin: unitTopWithin(u.ruleMap, u.truthTops),
    learnedTopWithin: unitTopWithin(u.learnedMap, u.truthTops),
    ruleLabelCount: leafSetFromMap(u.ruleMap).size,
    learnedLabelCount: leafSetFromMap(u.learnedMap).size,
    sameLeafSet: (() => {
      const a = leafSetFromMap(u.ruleMap), b = leafSetFromMap(u.learnedMap);
      return a.size === b.size && [...a].every((x) => b.has(x));
    })(),
  }))
  .sort((a, b) => b.confidence - a.confidence);
const nonFallbackEval = nearBoundary.filter((u) => u.confidence >= policy.fallbackThreshold);
const leafSetAgreementWithRule = (() => {
  let allIdentical = 0, nonFallbackIdentical = 0;
  for (const unit of evalUnits) {
    const rule = leafSetFromMap(unit.ruleMap), learned = leafSetFromMap(unit.learnedMap);
    const same = rule.size === learned.size && [...rule].every((x) => learned.has(x));
    if (same) allIdentical++;
    if (same && (policy.fallbackThreshold <= 0 || unit.confidence >= policy.fallbackThreshold)) nonFallbackIdentical++;
  }
  return {
    totalIdentical: allIdentical,
    totalUnits: evalUnits.length,
    nonFallbackIdentical,
    nonFallbackUnits: evalUnits.filter((u) => policy.fallbackThreshold <= 0 || u.confidence >= policy.fallbackThreshold).length,
  };
})();
const learnedBenefitAssessment = (() => {
  let improved = 0, worsened = 0, tied = 0, calibratedIdentical = 0, nonFallbackDistinct = 0;
  for (const unit of evalUnits) {
    const calibrated = primaryGateGetter(unit);
    const errC = unitWeightedError(calibrated, unit.truthTops);
    const errR = unitWeightedError(unit.ruleMap, unit.truthTops);
    if (errC < errR - 1e-9) improved++; else if (errC > errR + 1e-9) worsened++; else tied++;
    const ruleSet = leafSetFromMap(unit.ruleMap), calibratedSet = leafSetFromMap(calibrated);
    const same = ruleSet.size === calibratedSet.size && [...ruleSet].every((x) => calibratedSet.has(x));
    if (same) calibratedIdentical++;
    if (!same && (policy.fallbackThreshold <= 0 || unit.confidence >= policy.fallbackThreshold)) nonFallbackDistinct++;
  }
  const checks = {
    improvesAtLeastOneEvaluationUnit: improved > 0,
    worsensNoEvaluationUnit: worsened === 0,
    hasDistinctNonFallbackLeafOutput: nonFallbackDistinct > 0,
  };
  return {
    checks,
    improvedUnits: improved,
    worsenedUnits: worsened,
    tiedUnits: tied,
    calibratedLeafSetIdenticalUnits: calibratedIdentical,
    nonFallbackDistinctLeafUnits: nonFallbackDistinct,
    pass: Object.values(checks).every(Boolean),
    note: "The mechanical gate can pass through fallback. This benefit guard requires at least one evaluation-unit improvement over the deterministic rule tier, no evaluation unit worsened, and at least one distinct non-fallback leaf output.",
  };
})();

// ---- Held-out part-level analysis on the corpus test split ----
const testRows = corpus.splits.test;
const testVecs = await embedder.embed(testRows.map((r) => r.text));
const partRows = testRows.map((row, i) => {
  const gold = new Set(row.leaves);
  const rule = ruleLeafSet(row.text);
  const scored = scorePartWithFeatures(model, augmentFeatureVector(testVecs[i], [], "embedding"), policy);
  const learned = new Set(scored.fired.map((f) => f.label));
  const conf = partConfidence(scored, policy.confidenceMode ?? "min-fired").confidence;
  const gated = conf >= policy.fallbackThreshold ? learned : rule;
  return { row, gold, rule, learned, gated, conf };
});
const goldSets = partRows.map((r) => r.gold);
const partMetrics = {
  rule: leafMetrics(partRows.map((r) => r.rule), goldSets),
  learnedOnly: leafMetrics(partRows.map((r) => r.learned), goldSets),
  gatedAtPolicy: leafMetrics(partRows.map((r) => r.gated), goldSets),
};
const partThresholdSweep = [0, 0.3, 0.4, 0.5, 0.6, 0.65, 0.7, 0.8, 0.9, 0.95].map((threshold) => {
  const preds = partRows.map((r) => (threshold <= 0 || r.conf >= threshold ? r.learned : r.rule));
  const used = partRows.filter((r) => threshold <= 0 || r.conf >= threshold).length;
  const metrics = leafMetrics(preds, goldSets);
  return {
    threshold,
    nonFallbackShare: round(used / partRows.length),
    microF1: metrics.micro.f1,
    microPrecision: metrics.micro.precision,
    microRecall: metrics.micro.recall,
    macroF1: metrics.macroF1,
    exactRate: metrics.exactRate,
  };
});
const belowPolicyRows = partRows.filter((r) => r.conf < policy.fallbackThreshold);
const abovePolicyRows = partRows.filter((r) => r.conf >= policy.fallbackThreshold);
const partFallbackSubset = {
  belowThresholdCount: belowPolicyRows.length,
  aboveThresholdCount: abovePolicyRows.length,
  belowRule: leafMetrics(belowPolicyRows.map((r) => r.rule), belowPolicyRows.map((r) => r.gold)),
  belowLearned: leafMetrics(belowPolicyRows.map((r) => r.learned), belowPolicyRows.map((r) => r.gold)),
  aboveRule: leafMetrics(abovePolicyRows.map((r) => r.rule), abovePolicyRows.map((r) => r.gold)),
  aboveLearned: leafMetrics(abovePolicyRows.map((r) => r.learned), abovePolicyRows.map((r) => r.gold)),
};

function microCounts(predSets, goldSetsArg) {
  return predSets.map((pred, i) => {
    const g = goldSetsArg[i];
    const c = labelCounts(pred, g);
    return c;
  });
}
function bootstrapMicroDiff(countsA, countsB, { B = 2000, seed = SEED } = {}) {
  const n = countsA.length;
  return bootstrapDiffStat(n, (idx) => {
    let a = { tp: 0, fp: 0, fn: 0 }, b = { tp: 0, fp: 0, fn: 0 };
    for (const i of idx) {
      a.tp += countsA[i].tp; a.fp += countsA[i].fp; a.fn += countsA[i].fn;
      b.tp += countsB[i].tp; b.fp += countsB[i].fp; b.fn += countsB[i].fn;
    }
    return round(microFromCounts(a).f1 - microFromCounts(b).f1);
  }, { B, seed });
}
const partCounts = {
  rule: microCounts(partRows.map((r) => r.rule), goldSets),
  learned: microCounts(partRows.map((r) => r.learned), goldSets),
  gated: microCounts(partRows.map((r) => r.gated), goldSets),
};
const partPairedBootstrap = {
  gatedVsRuleMicroF1: bootstrapMicroDiff(partCounts.gated, partCounts.rule),
  learnedVsRuleMicroF1: bootstrapMicroDiff(partCounts.learned, partCounts.rule),
  gatedVsLearnedMicroF1: bootstrapMicroDiff(partCounts.gated, partCounts.learned),
};
const partWins = { wins: 0, ties: 0, losses: 0 };
for (let i = 0; i < partRows.length; i++) {
  const r = microFromCounts(partCounts.gated[i]).f1;
  const l = microFromCounts(partCounts.rule[i]).f1;
  if (r > l + 1e-9) partWins.wins++; else if (r < l - 1e-9) partWins.losses++; else partWins.ties++;
}

const partTops = partRows.map((r) => {
  const goldTops = deriveTops(labelsObjectFromSet(r.gold));
  const ruleTops = deriveTops(labelsObjectFromSet(r.rule));
  const learnedTops = deriveTops(labelsObjectFromSet(r.learned));
  const gatedTops = deriveTops(labelsObjectFromSet(r.gated));
  const ok = (tops) => ["context", "changeReq", "successCriterions"].every((k) => Math.abs(tops[k] - goldTops[k]) <= 5);
  return { goldTops, ruleTops, learnedTops, gatedTops, ruleWithin: ok(ruleTops), learnedWithin: ok(learnedTops), gatedWithin: ok(gatedTops) };
});
const partTopMetrics = {
  rule: { allTopsWithinRate: round(mean(partTops.map((t) => Number(t.ruleWithin)))), weightedMAE: round(mean(partTops.map((t) => Math.abs(weightedTotal(t.ruleTops) - weightedTotal(t.goldTops))))) },
  learnedOnly: { allTopsWithinRate: round(mean(partTops.map((t) => Number(t.learnedWithin)))), weightedMAE: round(mean(partTops.map((t) => Math.abs(weightedTotal(t.learnedTops) - weightedTotal(t.goldTops))))) },
  gatedAtPolicy: { allTopsWithinRate: round(mean(partTops.map((t) => Number(t.gatedWithin)))), weightedMAE: round(mean(partTops.map((t) => Math.abs(weightedTotal(t.gatedTops) - weightedTotal(t.goldTops))))) },
};

// ---- Held-out multi-part scenario drafts from the corpus test split ----
const draftGroups = new Map();
for (const row of corpus.splits.test) {
  if (!row.draftId) continue;
  if (!draftGroups.has(row.draftId)) draftGroups.set(row.draftId, []);
  draftGroups.get(row.draftId).push(row);
}
const testDrafts = [];
for (const [, rows] of draftGroups) {
  rows.sort((a, b) => (a.partIndex ?? 0) - (b.partIndex ?? 0));
  const text = rows.map((r) => r.text).join("\n");
  const goldSet = new Set(rows.flatMap((r) => r.leaves));
  const goldLabels = labelsObjectFromSet(goldSet);
  const truthTops = deriveTops(goldLabels);
  const ruleMap = analyzeLayered(text);
  const learnedMap = await learnedEngine.analyzeDraft(text);
  const confidence = learnedMap.modelConfidence ?? 0;
  const gatedMap = policy.fallbackThreshold > 0 && confidence < policy.fallbackThreshold ? ruleMap : learnedMap;
  testDrafts.push({ id: rows[0].draftId, text, goldSet, truthTops, ruleMap, learnedMap, gatedMap, confidence });
}

function draftMapBag(map, goldSet, truthTops) {
  const predSet = leafSetFromMap(map);
  const c = labelCounts(predSet, goldSet);
  const gaps = ALL_LEAVES.filter((l) => !l.conditional && !goldSet.has(l.label)).map((l) => l.label);
  const targets = (map.missing ?? []).slice(0, 3).map((m) => m.leaf);
  const gapSet = new Set(gaps);
  const hits = targets.filter((t) => gapSet.has(t));
  const precision = hits.length / 3;
  const recall = gaps.length ? new Set(hits).size / gaps.length : 0;
  return {
    tp: c.tp, fp: c.fp, fn: c.fn,
    weightedError: unitWeightedError(map, truthTops),
    topWithin: unitTopWithin(map, truthTops),
    exactTops: ["context", "changeReq", "successCriterions"].every((k) => map.tops[k] === truthTops[k]),
    suggestionPrecision: precision,
    suggestionRecall: recall,
  };
}

for (const item of testDrafts) {
  item.arms = {
    rule: draftMapBag(item.ruleMap, item.goldSet, item.truthTops),
    learned: draftMapBag(item.learnedMap, item.goldSet, item.truthTops),
    gated: draftMapBag(item.gatedMap, item.goldSet, item.truthTops),
  };
}

function sumDraftArms(items, arm) {
  const rows = items.map((i) => i.arms[arm]);
  const c = rows.reduce((a, r) => ({ tp: a.tp + r.tp, fp: a.fp + r.fp, fn: a.fn + r.fn }), { tp: 0, fp: 0, fn: 0 });
  const micro = microFromCounts(c);
  return {
    n: items.length,
    meanWeightedError: round(mean(rows.map((r) => r.weightedError))),
    topWithinRate: round(mean(rows.map((r) => Number(r.topWithin)))),
    exactTopsRate: round(mean(rows.map((r) => Number(r.exactTops)))),
    leafMicroPrecision: round(micro.precision),
    leafMicroRecall: round(micro.recall),
    leafMicroF1: round(micro.f1),
    leafTp: c.tp, leafFp: c.fp, leafFn: c.fn,
    suggestionPrecisionAt3: round(mean(rows.map((r) => r.suggestionPrecision))),
    suggestionRecallAt3: round(mean(rows.map((r) => r.suggestionRecall))),
  };
}
const testDraftMetrics = {
  rule: sumDraftArms(testDrafts, "rule"),
  learnedOnly: sumDraftArms(testDrafts, "learned"),
  gatedAtPolicy: sumDraftArms(testDrafts, "gated"),
};
const draftWins = { wins: 0, ties: 0, losses: 0 };
for (const item of testDrafts) {
  const g = item.arms.gated.weightedError;
  const r = item.arms.rule.weightedError;
  if (g < r - 1e-9) draftWins.wins++; else if (g > r + 1e-9) draftWins.losses++; else draftWins.ties++;
}
function bootstrapDraftDiff(armA, armB, field, { B = 2000, seed = SEED } = {}) {
  return bootstrapDiffStat(testDrafts.length, (idx) => {
    let va = 0, vb = 0;
    for (const i of idx) {
      va += testDrafts[i].arms[armA][field];
      vb += testDrafts[i].arms[armB][field];
    }
    return round((va - vb) / idx.length);
  }, { B, seed });
}
function bootstrapDraftMicroDiff(armA, armB, { B = 2000, seed = SEED } = {}) {
  return bootstrapDiffStat(testDrafts.length, (idx) => {
    const a = { tp: 0, fp: 0, fn: 0 }, b = { tp: 0, fp: 0, fn: 0 };
    for (const i of idx) {
      const x = testDrafts[i].arms[armA], y = testDrafts[i].arms[armB];
      a.tp += x.tp; a.fp += x.fp; a.fn += x.fn;
      b.tp += y.tp; b.fp += y.fp; b.fn += y.fn;
    }
    return round(microFromCounts(a).f1 - microFromCounts(b).f1);
  }, { B, seed });
}
const testDraftPairedBootstrap = {
  gatedVsRule: {
    meanWeightedError: bootstrapDraftDiff("gated", "rule", "weightedError"),
    topWithinRate: bootstrapDraftDiff("gated", "rule", "topWithin"),
    leafMicroF1: bootstrapDraftMicroDiff("gated", "rule"),
    suggestionPrecisionAt3: bootstrapDraftDiff("gated", "rule", "suggestionPrecision"),
    suggestionRecallAt3: bootstrapDraftDiff("gated", "rule", "suggestionRecall"),
  },
  learnedVsRule: {
    meanWeightedError: bootstrapDraftDiff("learned", "rule", "weightedError"),
    topWithinRate: bootstrapDraftDiff("learned", "rule", "topWithin"),
    leafMicroF1: bootstrapDraftMicroDiff("learned", "rule"),
  },
  gatedVsLearned: {
    meanWeightedError: bootstrapDraftDiff("gated", "learned", "weightedError"),
    leafMicroF1: bootstrapDraftMicroDiff("gated", "learned"),
  },
};

const belowDrafts = testDrafts.filter((d) => d.confidence < policy.fallbackThreshold);
const aboveDrafts = testDrafts.filter((d) => d.confidence >= policy.fallbackThreshold);
const testDraftFallbackSubset = {
  belowThresholdCount: belowDrafts.length,
  aboveThresholdCount: aboveDrafts.length,
  belowRule: sumDraftArms(belowDrafts, "rule"),
  belowLearned: sumDraftArms(belowDrafts, "learned"),
  aboveRule: sumDraftArms(aboveDrafts, "rule"),
  aboveLearned: sumDraftArms(aboveDrafts, "learned"),
};

await learnedEngine.dispose();
await embedder.dispose();

const results = {
  meta: {
    generatedAt: new Date().toISOString(),
    mode: "read-only fallback-boundary stress analysis over the frozen model artifact and frozen fixtures; no training and no live generative model calls",
    artifactPath: "prototype/learned-tier/model/learned-tier-model.json",
    modelHash: artifact.modelHash,
    confidenceMode: policy.confidenceMode,
    fallbackThreshold: policy.fallbackThreshold,
    evalUnits: evalUnits.length,
    testPartRows: partRows.length,
    testScenarioDrafts: testDrafts.length,
    bootstrap: { resamples: 2000, seed: SEED, interval: "95% percentile" },
    note: "Corpus test rows and scenario drafts are domain-disjoint but share generator templates with train; frozen evaluation fixtures are the out-of-distribution check.",
  },
  evalFixtures: {
    rule: ruleMetrics,
    learnedOnly: learnedMetrics,
    calibratedFallback: calibratedMetrics,
    oracleByWeightedError: oracleMetrics,
    calibratedThreshold: policy.fallbackThreshold,
    nonFallbackCount: nonFallbackEval.length,
    nonFallbackShare: round(nonFallbackEval.length / evalUnits.length),
    nonFallbackUnits: nonFallbackEval,
    leafSetAgreementWithRule,
    learnedBenefitAssessment,
    unitsSortedByConfidence: nearBoundary,
    thresholdSweep: sweep,
    pairedBootstrap: evalPairedBootstrap,
    winTieLoss: {
      calibratedVsRule: winTieLoss(evalUnits, primaryGateGetter, ruleGetter, (u) => u.truthTops),
      nonFallbackVsRule: winTieLoss(nonFallbackEval.map((u) => evalUnits.find((x) => x.id === u.id)), primaryGateGetter, ruleGetter, (u) => u.truthTops),
      learnedOnlyVsRule: winTieLoss(evalUnits, (u) => u.learnedMap, ruleGetter, (u) => u.truthTops),
    },
  },
  heldOutCorpus: {
    partLevel: {
      metrics: partMetrics,
      thresholdSweep: partThresholdSweep,
      fallbackSubset: partFallbackSubset,
      pairedBootstrap: partPairedBootstrap,
      winTieLossGatedVsRule: partWins,
      derivedTops: partTopMetrics,
    },
    scenarioDrafts: {
      metrics: testDraftMetrics,
      fallbackSubset: testDraftFallbackSubset,
      pairedBootstrap: testDraftPairedBootstrap,
      winTieLossGatedVsRule: draftWins,
      confidenceDistribution: {
        min: round(Math.min(...testDrafts.map((d) => d.confidence))),
        median: round([...testDrafts.map((d) => d.confidence)].sort((a, b) => a - b)[Math.floor(testDrafts.length / 2)]),
        max: round(Math.max(...testDrafts.map((d) => d.confidence))),
        atOrAboveThreshold: aboveDrafts.length,
      },
    },
  },
};

const outPath = join(OUT_DIR, "boundary-stress.json");
writeFileSync(outPath, JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify({
  outPath,
  evalFixtures: {
    rule: { allWithin: ruleMetrics.combinedScore.allTopsWithinRate, mae: ruleMetrics.combinedScore.weightedScoreMAE },
    learnedOnly: { allWithin: learnedMetrics.combinedScore.allTopsWithinRate, mae: learnedMetrics.combinedScore.weightedScoreMAE },
    calibrated: { allWithin: calibratedMetrics.combinedScore.allTopsWithinRate, mae: calibratedMetrics.combinedScore.weightedScoreMAE, nonFallback: results.evalFixtures.nonFallbackShare },
    oracle: { allWithin: oracleMetrics.combinedScore.allTopsWithinRate, mae: oracleMetrics.combinedScore.weightedScoreMAE },
    leafSetAgreementWithRule: results.evalFixtures.leafSetAgreementWithRule,
    learnedBenefitAssessment: results.evalFixtures.learnedBenefitAssessment,
    pairedBootstrap: evalPairedBootstrap,
  },
  heldOutParts: partMetrics,
  partBootstrap: partPairedBootstrap,
  testDrafts: testDraftMetrics,
  draftBootstrap: testDraftPairedBootstrap,
  fallbackSubsets: {
    partBelowRule: partFallbackSubset.belowRule.micro.f1,
    partBelowLearned: partFallbackSubset.belowLearned.micro.f1,
    draftBelowRule: testDraftFallbackSubset.belowRule.leafMicroF1,
    draftBelowLearned: testDraftFallbackSubset.belowLearned.leafMicroF1,
  },
}, null, 2));
