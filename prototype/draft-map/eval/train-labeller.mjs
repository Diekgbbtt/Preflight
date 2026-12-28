// Training and calibration pipeline for the throwaway draft-map shallow heads.
// Splits are frozen in the fixture: train fits weights, calibration selects thresholds and
// gating, test is evaluated once. None of the evaluation drafts or score cases enter training.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  HEAD_LAYOUT, LEAF_SPECS, DETAIL_KEYS, TOP_KEYS, DEFAULT_HEAD_POLICY,
  trainHeads, computeLogits, logitsToMap, evaluatePartSplit,
} from "../heads.mjs";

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
  const counts = Object.fromEntries(Object.entries(corpus.splits).map(([name, rows]) => [name, rows.length]));
  const duplicateIds = (() => {
    const seen = new Set(), dup = [];
    for (const r of corpus.all) { if (seen.has(r.id)) dup.push(r.id); seen.add(r.id); }
    return dup;
  })();
  const duplicateTexts = (() => {
    const seen = new Map(), dup = [];
    for (const r of corpus.all) { const k = normalize(r.text); if (seen.has(k)) dup.push([seen.get(k), r.id]); else seen.set(k, r.id); }
    return dup;
  })();
  return {
    frozen: true,
    splitPolicy: corpus.doc.meta.splitPolicy,
    counts,
    hashes: Object.fromEntries(Object.entries(corpus.splits).map(([name, rows]) => [name, hashRows(rows)])),
    totalRows: corpus.all.length,
    duplicateIds,
    duplicateTexts,
    disjoint: duplicateIds.length === 0 && duplicateTexts.length === 0,
  };
}

function sentencePieces(text) {
  return String(text)
    .split(/\n|[.!?;](?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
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

/** Verify that no corpus row overlaps the evaluation drafts, score cases or calibration examples. */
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
  return { referenceTexts: referenceTexts.length, referencePieces: refPieces.length, exactMatches: exact, nearMatchesOver0_7: near, passed: exact.length === 0 };
}

export function precomputeLogits(model, embeddings) {
  return embeddings.map((vec) => logitsToMap(model, computeLogits(model, vec)));
}

function leafPredictionSet(split, policy) {
  const cfg = { ...DEFAULT_HEAD_POLICY, ...policy };
  const present = new Set();
  for (const spec of LEAF_SPECS) {
    const zLeaf = split.leaf[spec.key];
    const zDetail = spec.detail === "successCriterions" ? 0 : split.detail[spec.detail];
    const zTop = spec.parentTop ? split.top[spec.parentTop] : 0;
    const gatedLogit = zLeaf + cfg.alphaDetail * zDetail + cfg.alphaTop * zTop;
    const rawProb = 1 / (1 + Math.exp(-zLeaf));
    const gatedProb = 1 / (1 + Math.exp(-gatedLogit));
    if (gatedProb >= cfg.leafThreshold || rawProb >= cfg.fallbackThreshold) present.add(spec.key);
  }
  return present;
}

function flatPredictionSet(split, threshold) {
  const present = new Set();
  for (const spec of LEAF_SPECS) {
    const rawProb = 1 / (1 + Math.exp(-split.leaf[spec.key]));
    if (rawProb >= threshold) present.add(spec.key);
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
  const perLabel = {};
  for (const spec of LEAF_SPECS) {
    const t = tp.get(spec.key), f = fp.get(spec.key), m = fn.get(spec.key);
    tpAll += t; fpAll += f; fnAll += m;
    const p = t + f > 0 ? t / (t + f) : 0;
    const r = t + m > 0 ? t / (t + m) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    perLabel[spec.key] = { tp: t, fp: f, fn: m, f1 };
    if (t + m > 0) { f1sum += f1; supported++; }
    else f1sum += 0;
  }
  const macroF1 = f1sum / LEAF_SPECS.length;
  const microP = tpAll + fpAll > 0 ? tpAll / (tpAll + fpAll) : 0;
  const microR = tpAll + fnAll > 0 ? tpAll / (tpAll + fnAll) : 0;
  const microF1 = microP + microR > 0 ? (2 * microP * microR) / (microP + microR) : 0;
  return { macroF1, microF1, supported, tp: tpAll, fp: fpAll, fn: fnAll };
}

function thresholdSearch(splits, rows, label, probsFn) {
  const grid = [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8];
  let best = null;
  for (const threshold of grid) {
    let tp = 0, fp = 0, fn = 0;
    for (let n = 0; n < rows.length; n++) {
      const truth = new Set(rows[n].leaves);
      for (const spec of LEAF_SPECS) {
        if (spec.detail !== label && label !== "all") continue;
        const key = label === "all" ? spec.key : spec.label;
        const t = truth.has(spec.label);
        const p = probsFn(splits[n], label === "all" ? spec.key : key) >= threshold;
        if (p && t) tp++; else if (p && !t) fp++; else if (!p && t) fn++;
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    if (!best || f1 > best.f1 || (f1 === best.f1 && threshold < best.threshold)) best = { threshold, f1, precision, recall };
  }
  return best;
}

/** Select gating, thresholds and fallback on the calibration split only. */
export function calibratePolicy({ model, calibEmbeddings, calibRows }) {
  const splits = precomputeLogits(model, calibEmbeddings);
  const alphaDetailGrid = [0, 0.3, 0.6, 1.0];
  const alphaTopGrid = [0, 0.25, 0.5, 0.75];
  const leafThresholdGrid = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
  const fallbackGrid = [0.8, 0.95];
  let best = null;
  let evaluated = 0;
  for (const alphaDetail of alphaDetailGrid) {
    for (const alphaTop of alphaTopGrid) {
      for (const leafThreshold of leafThresholdGrid) {
        for (const fallbackThreshold of fallbackGrid) {
          evaluated++;
          const policy = { ...DEFAULT_HEAD_POLICY, alphaDetail, alphaTop, leafThreshold, fallbackThreshold };
          const preds = splits.map((s) => leafPredictionSet(s, policy));
          const sc = scoreLeafSets(preds, calibRows);
          const candidate = { alphaDetail, alphaTop, leafThreshold, fallbackThreshold, macroF1: sc.macroF1, microF1: sc.microF1 };
          const better = !best
            || candidate.macroF1 > best.macroF1 + 1e-12
            || (Math.abs(candidate.macroF1 - best.macroF1) <= 1e-12 && candidate.microF1 > best.microF1 + 1e-12)
            || (Math.abs(candidate.macroF1 - best.macroF1) <= 1e-12 && Math.abs(candidate.microF1 - best.microF1) <= 1e-12 && candidate.leafThreshold < best.leafThreshold);
          if (better) best = candidate;
        }
      }
    }
  }
  // Select detail and top thresholds independently on calibration.
  const detailThreshold = (() => {
    let pick = { threshold: 0.5, f1: -1 };
    for (const t of [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7]) {
      let tp = 0, fp = 0, fn = 0;
      for (let n = 0; n < calibRows.length; n++) {
        const truthBuckets = new Set(calibRows[n].leaves.map((l) => LEAF_SPECS.find((s) => s.label === l).detail));
        for (const d of DETAIL_KEYS) {
          const p = 1 / (1 + Math.exp(-splits[n].detail[d])) >= t;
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
        const truth = { context: buckets.has("systemContext") || buckets.has("taskContext"), changeReq: buckets.has("functional") || buckets.has("target") || buckets.has("consequents"), successCriterions: buckets.has("successCriterions") };
        for (const k of TOP_KEYS) {
          const p = 1 / (1 + Math.exp(-splits[n].top[k])) >= t;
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

  const hierarchical = { ...DEFAULT_HEAD_POLICY, ...best, detailThreshold, topThreshold };
  delete hierarchical.macroF1; delete hierarchical.microF1;

  // Flat ablation threshold: one global leaf threshold, no gating, no fallback.
  let flatBest = null;
  for (const threshold of [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]) {
    const preds = splits.map((s) => flatPredictionSet(s, threshold));
    const sc = scoreLeafSets(preds, calibRows);
    const candidate = { threshold, macroF1: sc.macroF1, microF1: sc.microF1 };
    if (!flatBest || candidate.macroF1 > flatBest.macroF1 || (candidate.macroF1 === flatBest.macroF1 && candidate.microF1 > flatBest.microF1)) flatBest = candidate;
  }
  const flat = { ...DEFAULT_HEAD_POLICY, alphaDetail: 0, alphaTop: 0, leafThreshold: flatBest.threshold, fallbackThreshold: 1.01, detailThreshold, topThreshold };

  const calibHierPreds = splits.map((s) => leafPredictionSet(s, hierarchical));
  const calibFlatPreds = splits.map((s) => flatPredictionSet(s, flat.leafThreshold));
  return {
    hierarchical,
    flat,
    calibrationSearch: {
      combinationsEvaluated: evaluated,
      best: best,
      flatBest,
      detailThreshold,
      topThreshold,
      calibrationLeafScores: {
        hierarchical: scoreLeafSets(calibHierPreds, calibRows),
        flat: scoreLeafSets(calibFlatPreds, calibRows),
      },
      calibrationDetailTop: {
        detailThreshold,
        topThreshold,
        note: "detail and top thresholds maximize calibration F1 independently; heads are not used for symbolic top scoring",
      },
    },
  };
}

export function modelHash(model) {
  const h = createHash("sha256");
  h.update(JSON.stringify(model.headKeys));
  h.update(Buffer.from(model.weights.buffer));
  h.update(Buffer.from(model.biases.buffer));
  return h.digest("hex");
}

/**
 * Train over the frozen split. Optional l2 grid is selected on calibration only.
 */
export async function trainAndCalibrate({ embedder, corpus, l2Grid = [0.005, 0.01, 0.03], iterations = 1200, lr = 0.05, positiveBoost = "balanced" }) {
  const started = Date.now();
  const embedSplit = async (rows) => {
    if (!rows.length) return [];
    return embedder.embed(rows.map((r) => r.text));
  };
  const trainEmbeddings = await embedSplit(corpus.splits.train);
  const calibEmbeddings = await embedSplit(corpus.splits.calibration);
  const testEmbeddings = await embedSplit(corpus.splits.test);
  const embedMs = Date.now() - started;

  const l2Results = [];
  let chosen = null;
  for (const l2 of l2Grid) {
    const trainStarted = Date.now();
    const model = trainHeads({ embeddings: trainEmbeddings, rows: corpus.splits.train, iterations, lr, l2, positiveBoost });
    const trainMs = Date.now() - trainStarted;
    const calibrated = calibratePolicy({ model, calibEmbeddings, calibRows: corpus.splits.calibration });
    const entry = {
      l2,
      trainMs,
      model,
      calibrated,
      calibrationLeafMacroF1: calibrated.calibrationSearch.calibrationLeafScores.hierarchical.macroF1,
      calibrationLeafMicroF1: calibrated.calibrationSearch.calibrationLeafScores.hierarchical.microF1,
    };
    l2Results.push({
      l2, trainMs,
      calibrationLeafMacroF1: entry.calibrationLeafMacroF1,
      calibrationLeafMicroF1: entry.calibrationLeafMicroF1,
      selectedPolicy: calibrated.hierarchical,
    });
    const better = !chosen
      || entry.calibrationLeafMacroF1 > chosen.calibrationLeafMacroF1 + 1e-12
      || (Math.abs(entry.calibrationLeafMacroF1 - chosen.calibrationLeafMacroF1) <= 1e-12 && entry.calibrationLeafMicroF1 > chosen.calibrationLeafMicroF1 + 1e-12);
    if (better) chosen = entry;
  }

  const model = chosen.model;
  const { hierarchical, flat, calibrationSearch } = chosen.calibrated;
  const calibHier = evaluatePartSplit({ model, embeddings: calibEmbeddings, rows: corpus.splits.calibration, policy: hierarchical, mode: "hierarchical" });
  const calibFlat = evaluatePartSplit({ model, embeddings: calibEmbeddings, rows: corpus.splits.calibration, policy: flat, mode: "flat" });
  const testHier = evaluatePartSplit({ model, embeddings: testEmbeddings, rows: corpus.splits.test, policy: hierarchical, mode: "hierarchical" });
  const testFlat = evaluatePartSplit({ model, embeddings: testEmbeddings, rows: corpus.splits.test, policy: flat, mode: "flat" });

  return {
    model,
    modelHash: modelHash(model),
    trainEmbeddings,
    calibEmbeddings,
    testEmbeddings,
    policies: { hierarchical, flat },
    l2Grid: l2Results,
    selectedL2: chosen.l2,
    calibrationSearch,
    evaluation: { calibration: { hierarchical: calibHier, flat: calibFlat }, test: { hierarchical: testHier, flat: testFlat } },
    timings: { embedMs, totalMs: Date.now() - started, trainMs: chosen.trainMs },
  };
}
