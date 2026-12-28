// Throwaway offline threshold selector for the TypeSafe calibration experiment.
// Applies the pre-registered grid and F1 rules from typesafe-calibration-plan.md.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_LEAVES, LABEL_KEYS, leafKey } from "../draft-map.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const [resultsArg, outArg] = process.argv.slice(2);
const resultsPath = resolve(HERE, resultsArg ?? "results/calibration-probabilities.json");
const outPath = resolve(HERE, outArg ?? "results/calibrated-policy.json");
const resultsBytes = readFileSync(resultsPath);
const doc = JSON.parse(resultsBytes.toString("utf8"));
const rows = doc.rows;
if (!Array.isArray(rows) || !rows.length) throw new Error("calibration results have no rows");

const GRID = Array.from({ length: 19 }, (_, i) => Number(((i + 1) * 0.05).toFixed(2)));
const goldSets = rows.map((row) => new Set(row.goldLeafKeys));
const leavesByBucket = Object.fromEntries(LABEL_KEYS.map((bucket) => [bucket, ALL_LEAVES.filter((leaf) => leaf.detail === bucket)]));

function f1(tp, fp, fn) {
  const denom = 2 * tp + fp + fn;
  return denom ? (2 * tp) / denom : 0;
}
function chooseThreshold(scoreAt) {
  let best = { threshold: GRID[0], f1: -1 };
  for (const threshold of GRID) {
    const { tp, fp, fn } = scoreAt(threshold);
    const value = f1(tp, fp, fn);
    if (value > best.f1 + 1e-12 || (Math.abs(value - best.f1) <= 1e-12 && threshold > best.threshold)) {
      best = { threshold, f1: value };
    }
  }
  return best;
}
function addCounts(totals, predicted, gold) {
  if (predicted && gold) totals.tp++;
  else if (predicted && !gold) totals.fp++;
  else if (!predicted && gold) totals.fn++;
}
function leafMetrics(probField, leafThresholds, { applicabilityThresholds = null } = {}) {
  const totals = { tp: 0, fp: 0, fn: 0 };
  const perLeaf = {};
  for (const leaf of ALL_LEAVES) {
    const key = leafKey(leaf);
    const bucket = leaf.detail;
    const appThreshold = applicabilityThresholds?.[bucket];
    const local = { tp: 0, fp: 0, fn: 0 };
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const gold = goldSets[i].has(key);
      const appOk = appThreshold == null || row.applicability47[bucket] >= appThreshold;
      const predicted = appOk && row[probField][key] >= leafThresholds[key];
      addCounts(totals, predicted, gold);
      addCounts(local, predicted, gold);
    }
    perLeaf[key] = {
      tp: local.tp,
      fp: local.fp,
      fn: local.fn,
      precision: local.tp + local.fp ? Number((local.tp / (local.tp + local.fp)).toFixed(4)) : null,
      recall: local.tp + local.fn ? Number((local.tp / (local.tp + local.fn)).toFixed(4)) : null,
      f1: Number(f1(local.tp, local.fp, local.fn).toFixed(4)),
    };
  }
  return {
    micro: {
      tp: totals.tp,
      fp: totals.fp,
      fn: totals.fn,
      precision: totals.tp + totals.fp ? Number((totals.tp / (totals.tp + totals.fp)).toFixed(4)) : null,
      recall: totals.tp + totals.fn ? Number((totals.tp / (totals.tp + totals.fn)).toFixed(4)) : null,
      f1: Number(f1(totals.tp, totals.fp, totals.fn).toFixed(4)),
    },
    perLeaf,
  };
}

function selectLeafThresholds(probField) {
  const support = {};
  const fallbackLeaves = [];
  const globalBest = chooseThreshold((threshold) => {
    const totals = { tp: 0, fp: 0, fn: 0 };
    for (let i = 0; i < rows.length; i++) {
      for (const leaf of ALL_LEAVES) {
        const key = leafKey(leaf);
        addCounts(totals, rows[i][probField][key] >= threshold, goldSets[i].has(key));
      }
    }
    return totals;
  });
  const thresholds = {};
  for (const leaf of ALL_LEAVES) {
    const key = leafKey(leaf);
    const positives = rows.filter((_, i) => goldSets[i].has(key)).length;
    const negatives = rows.length - positives;
    support[key] = { positive: positives, negative: negatives };
    if (positives < 2 || negatives < 2) {
      thresholds[key] = globalBest.threshold;
      fallbackLeaves.push(key);
      support[key].threshold = globalBest.threshold;
      support[key].fallback = true;
      continue;
    }
    const best = chooseThreshold((threshold) => {
      const totals = { tp: 0, fp: 0, fn: 0 };
      for (let i = 0; i < rows.length; i++) {
        addCounts(totals, rows[i][probField][key] >= threshold, goldSets[i].has(key));
      }
      return totals;
    });
    thresholds[key] = best.threshold;
    support[key].threshold = best.threshold;
    support[key].calibrationF1 = Number(best.f1.toFixed(4));
    support[key].fallback = false;
  }
  return { thresholds, support, globalThreshold: globalBest.threshold, globalF1: Number(globalBest.f1.toFixed(4)), fallbackLeaves };
}

function selectApplicabilityThresholds(leafThresholds) {
  const positiveByBucket = Object.fromEntries(LABEL_KEYS.map((bucket) => [
    bucket,
    rows.filter((_, i) => leavesByBucket[bucket].some((leaf) => goldSets[i].has(leafKey(leaf)))).length,
  ]));
  const globalBest = chooseThreshold((threshold) => {
    const totals = { tp: 0, fp: 0, fn: 0 };
    for (let i = 0; i < rows.length; i++) {
      for (const leaf of ALL_LEAVES) {
        const key = leafKey(leaf);
        const appOk = rows[i].applicability47[leaf.detail] >= threshold;
        addCounts(totals, appOk && rows[i].probabilities47[key] >= leafThresholds[key], goldSets[i].has(key));
      }
    }
    return totals;
  });
  const thresholds = {};
  const support = {};
  const fallbackBuckets = [];
  for (const bucket of LABEL_KEYS) {
    const leaves = leavesByBucket[bucket];
    const positiveRows = positiveByBucket[bucket];
    const negativeRows = rows.length - positiveRows;
    if (positiveRows < 2 || negativeRows < 2) {
      thresholds[bucket] = globalBest.threshold;
      fallbackBuckets.push(bucket);
      support[bucket] = { positiveRows, negativeRows, threshold: globalBest.threshold, fallback: true };
      continue;
    }
    const best = chooseThreshold((threshold) => {
      const totals = { tp: 0, fp: 0, fn: 0 };
      for (let i = 0; i < rows.length; i++) {
        const appOk = rows[i].applicability47[bucket] >= threshold;
        for (const leaf of leaves) {
          const key = leafKey(leaf);
          addCounts(totals, appOk && rows[i].probabilities47[key] >= leafThresholds[key], goldSets[i].has(key));
        }
      }
      return totals;
    });
    thresholds[bucket] = best.threshold;
    support[bucket] = {
      positiveRows,
      negativeRows,
      threshold: best.threshold,
      calibrationF1: Number(best.f1.toFixed(4)),
      fallback: false,
    };
  }
  return { thresholds, support, globalThreshold: globalBest.threshold, globalF1: Number(globalBest.f1.toFixed(4)), fallbackBuckets };
}

const selected40 = selectLeafThresholds("probabilities40");
const selected47 = selectLeafThresholds("probabilities47");
const selectedApplicability = selectApplicabilityThresholds(selected47.thresholds);

const metricsA = leafMetrics("probabilities40", selected40.thresholds);
const metricsB = leafMetrics("probabilities47", selected47.thresholds, { applicabilityThresholds: selectedApplicability.thresholds });
const metricsBNoGate = leafMetrics("probabilities47", selected47.thresholds);
const metricsFixed40 = leafMetrics("probabilities40", Object.fromEntries(ALL_LEAVES.map((leaf) => [leafKey(leaf), 0.7])));

const output = {
  meta: {
    generatedAt: new Date().toISOString(),
    selectionRule: "typesafe-calibration-v1",
    grid: GRID,
    calibrationResults: resultsArg ?? "eval/results/calibration-probabilities.json",
    calibrationResultsSha256: createHash("sha256").update(resultsBytes).digest("hex"),
    sourceSubsetSha256: doc.meta.sourceSubsetSha256,
    modelId: doc.meta.modelId,
    questionSetVersion40: doc.meta.questionSetVersion40,
    questionSetHash40: doc.meta.questionSetHash40,
    questionSetVersion47: doc.meta.questionSetVersion47,
    questionSetHash47: doc.meta.questionSetHash47,
    rows: rows.length,
  },
  leafThresholds40: selected40.thresholds,
  leafThresholds47: selected47.thresholds,
  applicabilityThresholds: selectedApplicability.thresholds,
  selection: {
    globalLeafThreshold40: selected40.globalThreshold,
    globalLeafF1_40: selected40.globalF1,
    globalLeafThreshold47: selected47.globalThreshold,
    globalLeafF1_47: selected47.globalF1,
    leafFallbacks40: selected40.fallbackLeaves,
    leafFallbacks47: selected47.fallbackLeaves,
    globalApplicabilityThreshold: selectedApplicability.globalThreshold,
    globalApplicabilityF1: selectedApplicability.globalF1,
    applicabilityFallbacks: selectedApplicability.fallbackBuckets,
    leafSupport40: selected40.support,
    leafSupport47: selected47.support,
    applicabilitySupport: selectedApplicability.support,
  },
  calibrationInSample: {
    fixed40: { micro: metricsFixed40.micro },
    variantA: { micro: metricsA.micro, perLeaf: metricsA.perLeaf },
    variantBNoGate: { micro: metricsBNoGate.micro },
    variantB: { micro: metricsB.micro, perLeaf: metricsB.perLeaf },
  },
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({
  out: outPath,
  thresholds: {
    global40: selected40.globalThreshold,
    global47: selected47.globalThreshold,
    globalApplicability: selectedApplicability.globalThreshold,
    leafThresholds40: Object.values(selected40.thresholds).reduce((acc, value) => ({ ...acc, [value]: (acc[value] ?? 0) + 1 }), {}),
    leafThresholds47: Object.values(selected47.thresholds).reduce((acc, value) => ({ ...acc, [value]: (acc[value] ?? 0) + 1 }), {}),
    applicabilityThresholds: selectedApplicability.thresholds,
  },
  fallbacks: {
    leaves40: selected40.fallbackLeaves.length,
    leaves47: selected47.fallbackLeaves.length,
    applicability: selectedApplicability.fallbackBuckets.length,
  },
  calibrationInSample: {
    fixed40: metricsFixed40.micro,
    variantA: metricsA.micro,
    variantBNoGate: metricsBNoGate.micro,
    variantB: metricsB.micro,
  },
}, null, 2));
