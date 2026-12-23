// Training and calibration pipeline for the learned-tier prototype.
// Splits are frozen in the fixture. Train fits weights, calibration selects L2,
// gating, per-leaf thresholds and the fallback confidence threshold. Test is reported once.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  HEAD_LAYOUT, LEAF_SPECS, DETAIL_KEYS, TOP_KEYS, DEFAULT_HEAD_POLICY, PROOF_KEY,
  trainHeads, computeLogits, logitsToMap, scorePartFromLogits, scorePartFlatFromLogits,
  augmentFeatureRows, partConfidence, evaluatePartSplit, sigmoid,
} from "../heads.mjs";
import { detectLeaves } from "../../rule-tier/detectors.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = join(HERE, "fixtures", "part-corpus.json");
const normalize = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");

export function loadCorpus(path = CORPUS_PATH) {
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const all = [];
  for (const split of ["train", "calibration", "test"]) {
    for (const row of doc.splits[split] ?? []) all.push({ ...row, split });
  }
  return { doc, splits: doc.splits, all };
}

export function splitManifest(corpus) {
  const hashRows = (rows) => createHash("sha256").update(rows.map((r) => `${r.id}\t${r.text}\t${r.leaves.join("|")}`).join("\n")).digest("hex");
  const duplicateIds = (() => {
    const seen = new Set(), dup = [];
    for (const r of corpus.all) { if (seen.has(r.id)) dup.push(r.id); seen.add(r.id); }
    return dup;
  })();
  const seenText = new Map(), duplicateTexts = [];
  for (const r of corpus.all) {
    const k = normalize(r.text);
    if (seenText.has(k)) duplicateTexts.push([seenText.get(k), r.id]);
    else seenText.set(k, r.id);
  }
  const domains = Object.fromEntries(["train", "calibration", "test"].map((split) => [
    split, [...new Set((corpus.splits[split] ?? []).map((r) => r.domain))].sort(),
  ]));
  const domainSets = Object.values(domains).map((d) => new Set(d));
  const domainDisjoint = domainSets.every((set, i) => domainSets.every((other, j) => i === j || [...set].every((d) => !other.has(d))));
  return {
    frozen: true,
    splitPolicy: corpus.doc.meta.splitPolicy,
    counts: Object.fromEntries(Object.entries(corpus.splits).map(([name, rows]) => [name, rows.length])),
    hashes: Object.fromEntries(Object.entries(corpus.splits).map(([name, rows]) => [name, hashRows(rows)])),
    totalRows: corpus.all.length,
    duplicateIds,
    duplicateTexts,
    domains,
    domainDisjoint,
    disjoint: duplicateIds.length === 0 && duplicateTexts.length === 0 && domainDisjoint,
  };
}

function sentencePieces(text) {
  return String(text).split(/\n|[.!?;](?:\s+|$)/).map((s) => s.trim()).filter(Boolean);
}
function tokenSet(s) {
  return new Set(normalize(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean));
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Verify that no corpus row overlaps the frozen evaluation drafts, cases or examples. */
export function leakageCheck(corpus, referenceTexts) {
  const refPieces = [];
  for (const ref of referenceTexts) for (const piece of sentencePieces(ref.text)) refPieces.push({ id: ref.id, piece });
  const exact = [];
  const near = [];
  for (const row of corpus.all) {
    const rn = normalize(row.text);
    const rt = tokenSet(row.text);
    for (const ref of refPieces) {
      if (normalize(ref.piece) === rn) exact.push({ row: row.id, ref: ref.id, text: row.text });
      else {
        const j = jaccard(rt, tokenSet(ref.piece));
        if (j >= 0.7) near.push({ row: row.id, ref: ref.id, jaccard: Number(j.toFixed(2)), text: row.text });
      }
    }
  }
  return {
    referenceTexts: referenceTexts.length,
    referencePieces: refPieces.length,
    exactMatches: exact,
    nearMatchesOver0_7: near.slice(0, 50),
    nearMatchCount: near.length,
    passed: exact.length === 0,
  };
}

export function ruleLeafLabels(rows) {
  return rows.map((row) => [...new Set(Object.values(detectLeaves(row.text).labels).flat())]);
}

export function precomputeLogits(model, features) {
  return features.map((vec) => logitsToMap(model, computeLogits(model, vec)));
}

function leafPredictionSet(split, policy) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const present = new Set();
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const zDetail = spec.detail === PROOF_KEY ? 0 : split.detail[spec.detail];
    const zTop = spec.parentTop ? split.top[spec.parentTop] : 0;
    const gatedLogit = zLeaf + cfg.alphaDetail * zDetail + cfg.alphaTop * zTop;
    const prob = sigmoid(gatedLogit);
    const threshold = cfg.leafThresholds?.[spec.key] ?? cfg.leafThreshold;
    if (prob >= threshold) present.add(spec.key);
  }
  return present;
}

function flatPredictionSet(split, thresholds, fallbackThreshold) {
  const present = new Set();
  for (const spec of LEAF_SPECS) {
    const prob = sigmoid(split.leaf[spec.key]);
    const threshold = thresholds?.[spec.key] ?? fallbackThreshold;
    if (prob >= threshold) present.add(spec.key);
  }
  return present;
}

function scoreLeafSets(predSets, rows) {
  const tp = new Map(LEAF_SPECS.map((s) => [s.key, 0]));
  const fp = new Map(LEAF_SPECS.map((s) => [s.key, 0]));
  const fn = new Map(LEAF_SPECS.map((s) => [s.key, 0]));
  for (let n = 0; n < rows.length; n++) {
    const truth = new Set(rows[n].leaves);
    const pred = predSets[n];
    for (const spec of LEAF_SPECS) {
      const p = pred.has(spec.key), t = truth.has(spec.label);
      if (p && t) tp.set(spec.key, tp.get(spec.key) + 1);
      else if (p && !t) fp.set(spec.key, fp.get(spec.key) + 1);
      else if (!p && t) fn.set(spec.key, fn.get(spec.key) + 1);
    }
  }
  let f1sum = 0, supported = 0, tpAll = 0, fpAll = 0, fnAll = 0;
  for (const spec of LEAF_SPECS) {
    const t = tp.get(spec.key), f = fp.get(spec.key), m = fn.get(spec.key);
    tpAll += t; fpAll += f; fnAll += m;
    const p = t + f > 0 ? t / (t + f) : 0;
    const r = t + m > 0 ? t / (t + m) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    if (t + m > 0) { f1sum += f1; supported++; }
  }
  const macroF1 = f1sum / LEAF_SPECS.length;
  const microP = tpAll + fpAll > 0 ? tpAll / (tpAll + fpAll) : 0;
  const microR = tpAll + fnAll > 0 ? tpAll / (tpAll + fnAll) : 0;
  const microF1 = microP + microR > 0 ? (2 * microP * microR) / (microP + microR) : 0;
  return { macroF1, microF1, supported, tp: tpAll, fp: fpAll, fn: fnAll };
}

function calibrateLeafThresholds(splits, rows, alphaDetail, alphaTop, globalThreshold) {
  const grid = [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
  const thresholds = {};
  for (const spec of LEAF_SPECS) {
    const probs = new Array(rows.length);
    let support = 0;
    for (let n = 0; n < rows.length; n++) {
      const split = splits[n];
      const zLeaf = split.leaf[spec.key];
      const zDetail = spec.detail === PROOF_KEY ? 0 : split.detail[spec.detail];
      const zTop = spec.parentTop ? split.top[spec.parentTop] : 0;
      probs[n] = sigmoid(zLeaf + alphaDetail * zDetail + alphaTop * zTop);
      if (rows[n].leaves.includes(spec.label)) support++;
    }
    if (support < 3) {
      thresholds[spec.key] = globalThreshold;
      continue;
    }
    let best = null;
    for (const threshold of grid) {
      let tp = 0, fp = 0, fn = 0;
      for (let n = 0; n < rows.length; n++) {
        const p = probs[n] >= threshold;
        const t = rows[n].leaves.includes(spec.label);
        if (p && t) tp++; else if (p && !t) fp++; else if (!p && t) fn++;
      }
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      const closer = Math.abs(threshold - globalThreshold);
      const better = !best
        || f1 > best.f1 + 1e-12
        || (Math.abs(f1 - best.f1) <= 1e-12 && closer < Math.abs(best.threshold - globalThreshold) - 1e-12);
      if (better) best = { threshold, f1, precision, recall, support };
    }
    thresholds[spec.key] = best.threshold;
  }
  return thresholds;
}

function calibrateFlatThresholds(splits, rows) {
  const grid = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9];
  const thresholds = {};
  for (const spec of LEAF_SPECS) {
    const probs = new Array(rows.length);
    let support = 0;
    for (let n = 0; n < rows.length; n++) {
      probs[n] = sigmoid(splits[n].leaf[spec.key]);
      if (rows[n].leaves.includes(spec.label)) support++;
    }
    let best = null;
    for (const threshold of grid) {
      let tp = 0, fp = 0, fn = 0;
      for (let n = 0; n < rows.length; n++) {
        const p = probs[n] >= threshold;
        const t = rows[n].leaves.includes(spec.label);
        if (p && t) tp++; else if (p && !t) fp++; else if (!p && t) fn++;
      }
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      const better = !best
        || f1 > best.f1 + 1e-12
        || (Math.abs(f1 - best.f1) <= 1e-12 && threshold < best.threshold);
      if (better) best = { threshold, f1, precision, recall, support };
    }
    thresholds[spec.key] = best?.threshold ?? 0.5;
  }
  return thresholds;
}

function rowF1(truthLabels, predLabels) {
  const truth = new Set(truthLabels);
  const pred = new Set(predLabels);
  if (!truth.size && !pred.size) return 1;
  let tp = 0;
  for (const l of pred) if (truth.has(l)) tp++;
  const p = pred.size ? tp / pred.size : 0;
  const r = truth.size ? tp / truth.size : 0;
  return p + r > 0 ? (2 * p * r) / (p + r) : 0;
}

/** Select the fallback confidence threshold from calibration rows only. */
export function calibrateFallbackThreshold(splits, rows, policy) {
  const grid = [0, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
  const evaluations = [];
  for (const threshold of grid) {
    let kept = 0, exact = 0, f1Sum = 0, keptLeafTp = 0, keptLeafFp = 0, keptLeafFn = 0;
    for (let n = 0; n < rows.length; n++) {
      const scored = scorePartFromLogits({ headKeys: HEAD_LAYOUT.headKeys }, splits[n], policy);
      const conf = partConfidence(scored).confidence;
      if (conf < threshold) continue;
      kept++;
      const truth = new Set(rows[n].leaves);
      const pred = new Set(scored.fired.map((f) => f.label));
      if (truth.size === pred.size && [...truth].every((x) => pred.has(x))) exact++;
      f1Sum += rowF1(rows[n].leaves, [...pred]);
      for (const l of pred) if (truth.has(l)) keptLeafTp++; else keptLeafFp++;
      for (const l of truth) if (!pred.has(l)) keptLeafFn++;
    }
    const coverage = rows.length ? kept / rows.length : 0;
    const exactAccuracy = kept ? exact / kept : 0;
    const meanRowF1 = kept ? f1Sum / kept : 0;
    const microP = keptLeafTp + keptLeafFp > 0 ? keptLeafTp / (keptLeafTp + keptLeafFp) : 0;
    const microR = keptLeafTp + keptLeafFn > 0 ? keptLeafTp / (keptLeafTp + keptLeafFn) : 0;
    const microF1 = microP + microR > 0 ? (2 * microP * microR) / (microP + microR) : 0;
    evaluations.push({
      threshold, kept, coverage: Number(coverage.toFixed(4)),
      exactAccuracy: Number(exactAccuracy.toFixed(4)),
      meanRowF1: Number(meanRowF1.toFixed(4)),
      keptLeafMicroF1: Number(microF1.toFixed(4)),
    });
  }
  // Require a minimum kept sample and a stricter reliability target for kept rows only.
  const targetCoverage = 0.20;
  const eligible = evaluations.filter((e) => e.coverage >= targetCoverage && e.exactAccuracy >= 0.85 && e.meanRowF1 >= 0.90 && e.keptLeafMicroF1 >= 0.90);
  const fallbackChoice = evaluations
    .filter((e) => e.coverage >= targetCoverage && e.kept > 0)
    .sort((a, b) => b.exactAccuracy - a.exactAccuracy || b.meanRowF1 - a.meanRowF1 || a.threshold - b.threshold)[0]
    ?? { threshold: 0.9 };
  const selected = eligible.length ? eligible[0] : fallbackChoice;
  return {
    threshold: selected.threshold,
    selected,
    eligibleCount: eligible.length,
    evaluations,
    criterion: "lowest threshold with coverage >= 0.20, exactAccuracy >= 0.85, meanRowF1 >= 0.90 and keptLeafMicroF1 >= 0.90; otherwise highest exact accuracy at coverage >= 0.20",
  };
}

/** Select gating, per-leaf thresholds, flat thresholds and fallback threshold on calibration only. */
export function calibratePolicy({ model, calibFeatures, calibRows }) {
  const splits = precomputeLogits(model, calibFeatures);
  const alphaDetailGrid = [0.2, 0.3, 0.5, 0.7];
  const alphaTopGrid = [0.15, 0.25, 0.4];
  const leafThresholdGrid = [0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65];
  let best = null;
  let evaluated = 0;
  for (const alphaDetail of alphaDetailGrid) {
    for (const alphaTop of alphaTopGrid) {
      for (const leafThreshold of leafThresholdGrid) {
        evaluated++;
        const policy = { ...DEFAULT_HEAD_POLICY, alphaDetail, alphaTop, leafThreshold, leafThresholds: {} };
        const preds = splits.map((s) => leafPredictionSet(s, policy));
        const sc = scoreLeafSets(preds, calibRows);
        const candidate = { alphaDetail, alphaTop, leafThreshold, macroF1: sc.macroF1, microF1: sc.microF1 };
        const better = !best
          || candidate.macroF1 > best.macroF1 + 1e-12
          || (Math.abs(candidate.macroF1 - best.macroF1) <= 1e-12 && candidate.microF1 > best.microF1 + 1e-12)
          || (Math.abs(candidate.macroF1 - best.macroF1) <= 1e-12 && Math.abs(candidate.microF1 - best.microF1) <= 1e-12 && candidate.leafThreshold < best.leafThreshold);
        if (better) best = candidate;
      }
    }
  }
  const leafThresholds = calibrateLeafThresholds(splits, calibRows, best.alphaDetail, best.alphaTop, best.leafThreshold);
  const hierarchicalCore = {
    ...DEFAULT_HEAD_POLICY,
    alphaDetail: best.alphaDetail,
    alphaTop: best.alphaTop,
    leafThreshold: best.leafThreshold,
    leafThresholds,
  };
  const hierarchicalLeafPreds = splits.map((s) => leafPredictionSet(s, hierarchicalCore));
  const hierarchicalLeafScores = scoreLeafSets(hierarchicalLeafPreds, calibRows);

  const detailThreshold = (() => {
    let pick = { threshold: 0.5, f1: -1 };
    for (const t of [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7]) {
      let tp = 0, fp = 0, fn = 0;
      for (let n = 0; n < calibRows.length; n++) {
        const truthBuckets = new Set(calibRows[n].leaves.map((l) => LEAF_SPECS.find((s) => s.label === l).detail));
        for (const d of DETAIL_KEYS) {
          const p = sigmoid(splits[n].detail[d]) >= t;
          const y = truthBuckets.has(d);
          if (p && y) tp++; else if (p && !y) fp++; else if (!p && y) fn++;
        }
      }
      const p = tp + fp > 0 ? tp / (tp + fp) : 0, r = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
      if (f1 > pick.f1) pick = { threshold: t, f1 };
    }
    return pick.threshold;
  })();
  const topThreshold = (() => {
    let pick = { threshold: 0.5, f1: -1 };
    for (const t of [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7]) {
      let tp = 0, fp = 0, fn = 0;
      for (let n = 0; n < calibRows.length; n++) {
        const buckets = new Set(calibRows[n].leaves.map((l) => LEAF_SPECS.find((s) => s.label === l).detail));
        const truth = {
          context: buckets.has("systemContext") || buckets.has("taskContext"),
          changeReq: buckets.has("functional") || buckets.has("target") || buckets.has("consequents"),
          successCriterions: buckets.has("successCriterions"),
        };
        for (const k of TOP_KEYS) {
          const p = sigmoid(splits[n].top[k]) >= t;
          const y = truth[k];
          if (p && y) tp++; else if (p && !y) fp++; else if (!p && y) fn++;
        }
      }
      const p = tp + fp > 0 ? tp / (tp + fp) : 0, r = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
      if (f1 > pick.f1) pick = { threshold: t, f1 };
    }
    return pick.threshold;
  })();

  const hierarchical = { ...hierarchicalCore, detailThreshold, topThreshold };
  const fallback = calibrateFallbackThreshold(splits, calibRows, hierarchical);
  hierarchical.fallbackThreshold = fallback.threshold;

  const flatThresholds = calibrateFlatThresholds(splits, calibRows);
  const flat = {
    ...DEFAULT_HEAD_POLICY,
    alphaDetail: 0,
    alphaTop: 0,
    leafThreshold: 0.5,
    leafThresholds: flatThresholds,
    detailThreshold,
    topThreshold,
    fallbackThreshold: fallback.threshold,
  };
  const flatLeafPreds = splits.map((s) => flatPredictionSet(s, flatThresholds, 0.5));
  const flatLeafScores = scoreLeafSets(flatLeafPreds, calibRows);

  return {
    hierarchical,
    flat,
    fallbackCalibration: fallback,
    calibrationSearch: {
      combinationsEvaluated: evaluated,
      best,
      hierarchicalLeafScores,
      flatLeafScores,
      detailThreshold,
      topThreshold,
      perLeafThresholds: leafThresholds,
      flatThresholds,
    },
  };
}

export function modelHash(model) {
  const h = createHash("sha256");
  h.update(JSON.stringify([model.headKeys, model.featureMode, model.dimension]));
  h.update(Buffer.from(model.weights.buffer, model.weights.byteOffset, model.weights.byteLength));
  h.update(Buffer.from(model.biases.buffer, model.biases.byteOffset, model.biases.byteLength));
  return h.digest("hex");
}

/**
 * Train over the frozen split for one feature mode. L2 is selected on calibration only.
 * Embeddings are passed in so pure and hybrid runs share one encoder pass.
 */
export async function trainAndCalibrate({
  embeddings, corpus, featureMode = "embedding", l2Grid = [0.005, 0.02],
  epochs = 14, batchSize = 64, lr = 0.03, positiveBoost = "sqrt", seed = 20261223,
}) {
  const started = Date.now();
  if (!embeddings?.train || !embeddings?.calibration || !embeddings?.test) throw new Error("trainAndCalibrate needs split embeddings");
  const embedTrain = embeddings.train, embedCalib = embeddings.calibration, embedTest = embeddings.test;
  const ruleLabels = featureMode === "embedding+rule"
    ? {
      train: ruleLeafLabels(corpus.splits.train),
      calibration: ruleLeafLabels(corpus.splits.calibration),
      test: ruleLeafLabels(corpus.splits.test),
    }
    : null;
  const trainFeatures = augmentFeatureRows(embedTrain, corpus.splits.train, ruleLabels?.train, featureMode);
  const calibFeatures = augmentFeatureRows(embedCalib, corpus.splits.calibration, ruleLabels?.calibration, featureMode);
  const testFeatures = augmentFeatureRows(embedTest, corpus.splits.test, ruleLabels?.test, featureMode);
  const ruleFeatureMs = ruleLabels ? 0 : 0;

  const l2Results = [];
  let chosen = null;
  for (const l2 of l2Grid) {
    const trainStarted = Date.now();
    const model = trainHeads({
      features: trainFeatures, rows: corpus.splits.train, epochs, batchSize, lr, l2, positiveBoost, seed, featureMode,
    });
    const trainMs = Date.now() - trainStarted;
    const calibrated = calibratePolicy({ model, calibFeatures, calibRows: corpus.splits.calibration });
    const macro = calibrated.calibrationSearch.hierarchicalLeafScores.macroF1;
    const micro = calibrated.calibrationSearch.hierarchicalLeafScores.microF1;
    l2Results.push({
      l2, trainMs,
      calibrationLeafMacroF1: macro,
      calibrationLeafMicroF1: micro,
      fallbackThreshold: calibrated.hierarchical.fallbackThreshold,
      selectedAlpha: { alphaDetail: calibrated.hierarchical.alphaDetail, alphaTop: calibrated.hierarchical.alphaTop, leafThreshold: calibrated.hierarchical.leafThreshold },
    });
    const better = !chosen
      || macro > chosen.macro + 1e-12
      || (Math.abs(macro - chosen.macro) <= 1e-12 && micro > chosen.micro + 1e-12);
    if (better) chosen = { l2, model, calibrated, macro, micro, trainMs };
  }

  const model = chosen.model;
  const { hierarchical, flat, fallbackCalibration, calibrationSearch } = chosen.calibrated;
  const calibHier = evaluatePartSplit({ model, features: calibFeatures, rows: corpus.splits.calibration, policy: hierarchical, mode: "hierarchical" });
  const calibFlat = evaluatePartSplit({ model, features: calibFeatures, rows: corpus.splits.calibration, policy: flat, mode: "flat" });
  const testHier = evaluatePartSplit({ model, features: testFeatures, rows: corpus.splits.test, policy: hierarchical, mode: "hierarchical" });
  const testFlat = evaluatePartSplit({ model, features: testFeatures, rows: corpus.splits.test, policy: flat, mode: "flat" });

  return {
    featureMode,
    model,
    modelHash: modelHash(model),
    features: { train: trainFeatures, calibration: calibFeatures, test: testFeatures },
    policies: { hierarchical, flat },
    fallbackCalibration,
    l2Grid: l2Results,
    selectedL2: chosen.l2,
    calibrationSearch,
    evaluation: {
      calibration: { hierarchical: calibHier, flat: calibFlat },
      test: { hierarchical: testHier, flat: testFlat },
    },
    timings: {
      embedMs: 0,
      ruleFeatureMs,
      trainMs: chosen.trainMs,
      totalMs: Date.now() - started,
    },
  };
}

export function serializeModel(model) {
  const weightsB64 = Buffer.from(model.weights.buffer, model.weights.byteOffset, model.weights.byteLength).toString("base64");
  const biasesB64 = Buffer.from(model.biases.buffer, model.biases.byteOffset, model.biases.byteLength).toString("base64");
  return {
    ...model,
    weights: undefined,
    biases: undefined,
    weightsB64,
    biasesB64,
  };
}

export function deserializeModel(doc) {
  const wb = Buffer.from(doc.weightsB64, "base64");
  const bb = Buffer.from(doc.biasesB64, "base64");
  const weights = new Float32Array(wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.byteLength));
  const biases = new Float32Array(bb.buffer.slice(bb.byteOffset, bb.byteOffset + bb.byteLength));
  const { weightsB64, biasesB64, ...rest } = doc;
  return { ...rest, weights, biases };
}
