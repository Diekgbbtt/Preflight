// Training and calibration pipeline for the learned-tier prototype.
// Splits are frozen in the fixture. Train fits weights, calibration selects L2,
// gating, per-leaf thresholds and the fallback confidence threshold. Test is reported once.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import {
  HEAD_LAYOUT, LEAF_SPECS, LEAF_SPEC_BY_LABEL, DETAIL_KEYS, TOP_KEYS, DEFAULT_HEAD_POLICY, PROOF_KEY,
  trainHeads, computeLogits, logitsToMap, scorePartFromLogits, scorePartFlatFromLogits,
  augmentFeatureRows, partConfidence, evaluatePartSplit, sigmoid, CONFIDENCE_MODES,
} from "../heads.mjs";
import { detectLeaves } from "../../rule-tier/detectors.mjs";
import { sentencePieces, tokenKey, tokenSet, jaccard, normalize } from "../corpus/leakage-guard.mjs";
import { deriveTops, LABEL_KEYS } from "../../rule-tier/rubric.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const CORPUS_PATH = join(HERE, "fixtures", "part-corpus.json");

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

/** Verify that no corpus row overlaps the frozen evaluation drafts, cases or examples. */
export function leakageCheck(corpus, referenceTexts) {
  const refPieces = [];
  for (const ref of referenceTexts) {
    for (const piece of sentencePieces(ref.text)) {
      refPieces.push({ id: ref.id, piece, key: tokenKey(piece), set: tokenSet(piece) });
    }
  }
  const exact = [];
  const near = [];
  for (const row of corpus.all) {
    const rn = tokenKey(row.text);
    const rt = tokenSet(row.text);
    for (const ref of refPieces) {
      if (ref.key === rn) exact.push({ row: row.id, ref: ref.id, text: row.text });
      else {
        const j = jaccard(rt, ref.set);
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
    passed: exact.length === 0 && near.length === 0,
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
      // Beta 2 favors recall on calibration; the fallback guards low confidence.
      const fbeta = precision + recall > 0 ? (5 * precision * recall) / (4 * precision + recall) : 0;
      const better = !best
        || fbeta > best.fbeta + 0.002
        || (Math.abs(fbeta - best.fbeta) <= 0.002 && threshold < best.threshold);
      if (better) best = { threshold, fbeta, precision, recall, support };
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
      const fbeta = precision + recall > 0 ? (5 * precision * recall) / (4 * precision + recall) : 0;
      const better = !best
        || fbeta > best.fbeta + 0.002
        || (Math.abs(fbeta - best.fbeta) <= 0.002 && threshold < best.threshold);
      if (better) best = { threshold, fbeta, precision, recall, support };
    }
    thresholds[spec.key] = best?.threshold ?? 0.5;
  }
  return thresholds;
}

function labelsObjectFromSet(labelSet) {
  const labels = Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
  for (const label of labelSet) {
    const spec = LEAF_SPEC_BY_LABEL.get(label);
    if (!spec) throw new Error(`unknown label in calibration unit: ${label}`);
    labels[spec.detail].push(label);
  }
  return labels;
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Build calibration draft units: scenario drafts plus a 40% singleton / 60% multi-part mix. */
function buildCalibrationUnits(rows) {
  const byDraft = new Map();
  const byDomain = new Map();
  for (let n = 0; n < rows.length; n++) {
    const row = rows[n];
    if (row.draftId) {
      if (!byDraft.has(row.draftId)) byDraft.set(row.draftId, []);
      byDraft.get(row.draftId).push(n);
    } else {
      if (!byDomain.has(row.domain)) byDomain.set(row.domain, []);
      byDomain.get(row.domain).push(n);
    }
  }
  const units = [];
  for (const [id, indices] of byDraft) {
    units.push({ id, kind: "multi-part", indices: [...indices].sort((a, b) => (rows[a].partIndex ?? 0) - (rows[b].partIndex ?? 0)) });
  }
  const rng = seededRandom(20261223);
  const sizes = [3, 4, 5, 6, 7];
  for (const [domain, list] of byDomain) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const quota = Math.round(arr.length * 0.154);
    let si = 0;
    for (let i = 0; i < Math.min(quota, arr.length); i++) {
      units.push({ id: `single-${domain}-${i}`, kind: "singleton", indices: [arr[i]] });
    }
    let pos = quota;
    while (pos < arr.length) {
      const size = Math.min(sizes[si % sizes.length], arr.length - pos);
      si++;
      const indices = arr.slice(pos, pos + size);
      pos += size;
      units.push({ id: `group-${domain}-${units.length}`, kind: size === 1 ? "singleton" : "multi-part", indices });
    }
  }
  return units;
}

/**
 * Select the fallback confidence mode and threshold on calibration draft units only.
 * Units group scenario drafts and a realistic singleton/multi-part mix. A unit passes
 * only when all three derived tops are within one step of its gold tops.
 */
export function calibrateFallbackThreshold(splits, rows, policy) {
  const grid = Array.from({ length: 20 }, (_, i) => Number((i * 0.05).toFixed(2))).concat([0.97, 0.99]);
  const scored = splits.map((split) => scorePartFromLogits({ headKeys: HEAD_LAYOUT.headKeys }, split, policy));
  const partConfByMode = Object.fromEntries(
    CONFIDENCE_MODES.map((mode) => [mode, scored.map((s) => partConfidence(s, mode).confidence)]),
  );
  const firedSets = scored.map((s) => new Set(s.fired.map((f) => f.label)));
  const goldSets = rows.map((row) => new Set(row.leaves));
  const units = buildCalibrationUnits(rows);
  const unitData = units.map((unit) => {
    const pred = new Set();
    const gold = new Set();
    for (const i of unit.indices) {
      for (const l of firedSets[i]) pred.add(l);
      for (const l of goldSets[i]) gold.add(l);
    }
    const predTops = deriveTops(labelsObjectFromSet(pred));
    const goldTops = deriveTops(labelsObjectFromSet(gold));
    const topTolerance = ["context", "changeReq", "successCriterions"].every((k) => Math.abs(predTops[k] - goldTops[k]) <= 5);
    let exact = pred.size === gold.size;
    if (exact) for (const l of pred) if (!gold.has(l)) exact = false;
    const tp = [...pred].filter((l) => gold.has(l)).length;
    const fp = pred.size - tp;
    const fn = gold.size - tp;
    const confs = Object.fromEntries(
      CONFIDENCE_MODES.map((mode) => [mode, Math.min(...unit.indices.map((i) => partConfByMode[mode][i]))]),
    );
    return { unit, confs, topTolerance, exact, tp, fp, fn };
  });

  const resultsByMode = [];
  for (const mode of CONFIDENCE_MODES) {
    const evaluations = [];
    for (const threshold of grid) {
      let kept = 0, ok = 0, exact = 0, leafTp = 0, leafFp = 0, leafFn = 0, multiKept = 0;
      for (const data of unitData) {
        if (data.confs[mode] < threshold) continue;
        kept++;
        if (data.unit.kind !== "singleton") multiKept++;
        if (data.topTolerance) ok++;
        if (data.exact) exact++;
        leafTp += data.tp; leafFp += data.fp; leafFn += data.fn;
      }
      const microP = leafTp + leafFp > 0 ? leafTp / (leafTp + leafFp) : 0;
      const microR = leafTp + leafFn > 0 ? leafTp / (leafTp + leafFn) : 0;
      const microF1 = microP + microR > 0 ? (2 * microP * microR) / (microP + microR) : 0;
      evaluations.push({
        threshold,
        kept,
        coverage: Number((units.length ? kept / units.length : 0).toFixed(4)),
        topToleranceAccuracy: kept ? Number((ok / kept).toFixed(4)) : 0,
        exactLeafAccuracy: kept ? Number((exact / kept).toFixed(4)) : 0,
        keptLeafMicroF1: Number(microF1.toFixed(4)),
        multiPartCoverage: Number((multiKept / Math.max(1, units.filter((u) => u.kind !== "singleton").length)).toFixed(4)),
      });
    }
    const targetCoverage = 0.25;
    const eligible = evaluations.filter((e) => e.coverage >= targetCoverage && e.topToleranceAccuracy >= 0.85 && e.keptLeafMicroF1 >= 0.85);
    const selected = eligible.length
      ? [...eligible].sort((a, b) => a.threshold - b.threshold)[0]
      : [...evaluations.filter((e) => e.coverage >= targetCoverage && e.kept > 0)]
        .sort((a, b) => b.topToleranceAccuracy - a.topToleranceAccuracy || b.coverage - a.coverage || a.threshold - b.threshold)[0]
        ?? evaluations[evaluations.length - 1];
    resultsByMode.push({ mode, threshold: selected.threshold, eligibleCount: eligible.length, selected, evaluations });
  }
  const best = [...resultsByMode].sort((a, b) =>
    Number(b.eligibleCount > 0) - Number(a.eligibleCount > 0)
    || b.selected.topToleranceAccuracy - a.selected.topToleranceAccuracy
    || b.selected.coverage - a.selected.coverage
    || a.threshold - b.threshold)[0];
  return {
    threshold: best.threshold,
    confidenceMode: best.mode,
    selected: best.selected,
    eligibleCount: best.eligibleCount,
    units: {
      total: units.length,
      singleton: units.filter((u) => u.kind === "singleton").length,
      multiPart: units.filter((u) => u.kind !== "singleton").length,
      scenario: units.filter((u) => u.indices.length > 1 && u.id.includes("-draft-")).length,
    },
    byMode: Object.fromEntries(resultsByMode.map((r) => [r.mode, { threshold: r.threshold, eligibleCount: r.eligibleCount, selected: r.selected }])),
    evaluations: best.evaluations,
    criterion: "draft-level units (40% singleton, 60% multi-part); per mode pick the lowest threshold with coverage >= 0.25, topToleranceAccuracy >= 0.85 and keptLeafMicroF1 >= 0.85; if none, pick highest topToleranceAccuracy at coverage >= 0.25; then pick the mode with the highest topToleranceAccuracy",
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
  hierarchical.confidenceMode = fallback.confidenceMode;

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
    confidenceMode: fallback.confidenceMode,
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
