// Realistic-prompt boundary stress analysis for the learned-tier prototype.
// Read-only over the frozen model artifact, frozen fixtures and the new novel
// stress corpus. Dev split drives iteration and policy selection. Confirm is
// locked and evaluated once with the selected policy.
// Run from the repository root:
//   node prototype/learned-tier/eval/stress-realistic.mjs [--dev-only]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createEmbedder } from "../embedder.mjs";
import { deserializeModel } from "./train-labeller.mjs";
import { analyzeLayered } from "../../rule-tier/rule-tier.mjs";
import {
  deriveTops, weightedTotal, ALL_LEAVES, LABEL_KEYS, countLeaves, deriveDetails,
  rankMissingLeaves,
} from "../../rule-tier/rubric.mjs";
import { detectLeaves } from "../../rule-tier/detectors.mjs";
import {
  augmentFeatureVector, scorePartWithFeatures, partConfidence, CONFIDENCE_MODES,
  LEAF_SPEC_BY_LABEL,
} from "../heads.mjs";
import { splitDraftParts } from "../../shared/parts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const FIX = resolve(ROOT, "prototype/draft-map/eval/fixtures");
const CORPUS_PATH = join(HERE, "fixtures/stress-prompts.json");
const V2_CORPUS_PATH = join(HERE, "fixtures/part-corpus.json");
const MODEL_PATH = join(HERE, "../model/learned-tier-model.json");
const RESULTS_DIR = join(HERE, "results");
mkdirSync(RESULTS_DIR, { recursive: true });

const DEV_ONLY = process.argv.includes("--dev-only");
const MAX_PROB = "max-prob";
const ALL_MODES = [...CONFIDENCE_MODES, MAX_PROB];
const SEED = 20261223;
const BOOTSTRAP_B = 2000;
const THRESHOLD_GRID = [...Array.from({ length: 40 }, (_, i) => Number((i * 0.025).toFixed(3))), 0.99, 1];
const TOP_KEYS = ["context", "changeReq", "successCriterions"];

const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const round = (x, d = 4) => Number(Number(x).toFixed(d));
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

function bootstrapStat(n, stat, seed = SEED) {
  const rng = mulberry32(seed);
  const stats = new Array(BOOTSTRAP_B);
  const idx = new Array(n);
  for (let b = 0; b < BOOTSTRAP_B; b++) {
    for (let i = 0; i < n; i++) idx[i] = Math.floor(rng() * n);
    stats[b] = stat(idx);
  }
  stats.sort((a, b) => a - b);
  return [round(percentile(stats, 0.025)), round(percentile(stats, 0.975))];
}

let bootstrapSalt = 0;
const nextSeed = () => SEED + (bootstrapSalt++) * 7919;

// ---- Label set and map helpers ----
function labelsFromSet(labelSet) {
  const labels = Object.fromEntries(LABEL_KEYS.map((k) => [k, []]));
  for (const label of labelSet) {
    const spec = LEAF_SPEC_BY_LABEL.get(label);
    if (!spec) throw new Error(`unknown label: ${label}`);
    labels[spec.detail].push(label);
  }
  return labels;
}

function topsFromSet(labelSet) {
  return deriveTops(labelsFromSet(labelSet));
}

function mapFromSet(labelSet) {
  const labels = labelsFromSet(labelSet);
  const counts = countLeaves(labels);
  const details = deriveDetails(labels);
  const tops = deriveTops(labels);
  const score = weightedTotal(tops);
  const missing = rankMissingLeaves({ labels, details, tops, assessedBuckets: LABEL_KEYS });
  return { labels, tops, score, missing, details: counts.details };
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

function countPair(predSet, goldSet) {
  let tp = 0, fp = 0, fn = 0;
  for (const l of predSet) {
    if (goldSet.has(l)) tp++; else fp++;
  }
  for (const l of goldSet) if (!predSet.has(l)) fn++;
  return { tp, fp, fn };
}

function microFromCounts(c) {
  const precision = c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : 0;
  const recall = c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

function leafMetrics(predSets, goldSets) {
  const per = new Map(ALL_LEAVES.map((l) => [l.label, { tp: 0, fp: 0, fn: 0 }]));
  let TP = 0, FP = 0, FN = 0, exactRows = 0;
  for (let i = 0; i < goldSets.length; i++) {
    const pred = predSets[i];
    const gold = goldSets[i];
    if (pred.size === gold.size) {
      let same = true;
      for (const l of pred) if (!gold.has(l)) { same = false; break; }
      if (same) exactRows++;
    }
    for (const l of gold) {
      if (pred.has(l)) { TP++; per.get(l).tp++; } else { FN++; per.get(l).fn++; }
    }
    for (const l of pred) if (!gold.has(l)) { FP++; per.get(l).fp++; }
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
    n: goldSets.length,
    micro: {
      tp: TP, fp: FP, fn: FN,
      precision: round(micro.precision),
      recall: round(micro.recall),
      f1: round(micro.f1),
    },
    macroF1: round(supported ? f1sum / supported : 0),
    exactRows,
    exactRate: round(goldSets.length ? exactRows / goldSets.length : 0),
  };
}

function topsMetrics(predTopsList, goldTopsList) {
  let topPairs = 0, correctPairs = 0, allWithin = 0, exactTops = 0, weightedAbs = 0, stepAbs = 0;
  for (let i = 0; i < goldTopsList.length; i++) {
    const pred = predTopsList[i];
    const truth = goldTopsList[i];
    let allOk = true, exact = true;
    for (const k of TOP_KEYS) {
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
    n: goldTopsList.length,
    topPairAccuracy: round(topPairs ? correctPairs / topPairs : 0),
    allTopsWithinRate: round(goldTopsList.length ? allWithin / goldTopsList.length : 0),
    exactTopsRate: round(goldTopsList.length ? exactTops / goldTopsList.length : 0),
    weightedScoreMAE: round(goldTopsList.length ? weightedAbs / goldTopsList.length : 0),
    meanAbsoluteStepError: round(topPairs ? stepAbs / topPairs : 0),
  };
}

function winTieLossPart(predSets, ruleSets, goldSets) {
  let wins = 0, ties = 0, losses = 0;
  for (let i = 0; i < goldSets.length; i++) {
    const ep = countPair(predSets[i], goldSets[i]);
    const er = countPair(ruleSets[i], goldSets[i]);
    const dp = ep.fp + ep.fn;
    const dr = er.fp + er.fn;
    if (dp < dr) wins++; else if (dp > dr) losses++; else ties++;
  }
  return { wins, ties, losses };
}

function evaluateDrafts(drafts, predSets) {
  const leaf = leafMetrics(predSets, drafts.map((d) => d.goldSet));
  const predTops = predSets.map((s) => topsFromSet(s));
  const tops = topsMetrics(predTops, drafts.map((d) => d.goldTops));
  let sugP = 0, sugR = 0, wins = 0, ties = 0, losses = 0;
  let topWins = 0, topTies = 0, topLosses = 0;
  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    const predSet = predSets[i];
    const gaps = ALL_LEAVES.filter((l) => !l.conditional && !draft.goldSet.has(l.label)).map((l) => l.label);
    const gapSet = new Set(gaps);
    const missing = mapFromSet(predSet).missing.slice(0, 3).map((m) => m.leaf);
    const hits = missing.filter((x) => gapSet.has(x));
    sugP += hits.length / 3;
    sugR += gaps.length ? new Set(hits).size / gaps.length : 0;
    const predErr = Math.abs(weightedTotal(predTops[i]) - weightedTotal(draft.goldTops));
    const ruleErr = Math.abs(weightedTotal(draft.ruleTops) - weightedTotal(draft.goldTops));
    if (predErr < ruleErr - 1e-9) wins++; else if (predErr > ruleErr + 1e-9) losses++; else ties++;
    const predWithin = TOP_KEYS.every((k) => Math.abs(predTops[i][k] - draft.goldTops[k]) <= 5);
    const ruleWithin = TOP_KEYS.every((k) => Math.abs(draft.ruleTops[k] - draft.goldTops[k]) <= 5);
    if (predWithin && !ruleWithin) topWins++; else if (!predWithin && ruleWithin) topLosses++; else topTies++;
  }
  return {
    n: drafts.length,
    leaf,
    tops,
    suggestions: {
      meanPrecisionAt3: round(drafts.length ? sugP / drafts.length : 0),
      meanRecallAt3: round(drafts.length ? sugR / drafts.length : 0),
    },
    winTieLossVsRule: { wins, ties, losses },
    topToleranceWinTieLossVsRule: { wins: topWins, ties: topTies, losses: topLosses },
  };
}

// ---- Prepare a split ----
function buildSplitData(rows, embeddings, model, policy) {
  const rowsData = rows.map((row, i) => {
    const vector = embeddings[i];
    const features = augmentFeatureVector(vector, [], "embedding");
    const scored = scorePartWithFeatures(model, features, policy);
    const confs = {};
    for (const mode of CONFIDENCE_MODES) confs[mode] = partConfidence(scored, mode).confidence;
    confs[MAX_PROB] = scored.fired.length ? Number(scored.maxLeafGatedProb.toFixed(4)) : 0;
    const learnedSet = new Set(scored.fired.map((f) => f.label));
    const ruleSet = ruleLeafSet(row.text);
    const goldSet = new Set(row.leaves);
    return {
      index: i, row, text: row.text, origin: row.origin, domain: row.domain,
      goldSet, ruleSet, learnedSet,
      goldTops: topsFromSet(goldSet),
      learnedTops: topsFromSet(learnedSet),
      ruleTops: topsFromSet(ruleSet),
      confs,
      group: null,
    };
  });

  const groupMap = new Map();
  for (const item of rowsData) {
    const key = item.row.draftId ?? `single:${item.row.id}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        id: key,
        draftId: item.row.draftId ?? null,
        isDraft: Boolean(item.row.draftId),
        rowIndices: [],
        text: "",
        goldSet: new Set(),
        learnedUnion: new Set(),
        ruleDraftSet: new Set(),
        goldTops: null,
        ruleTops: null,
        draftConfs: {},
      });
    }
    const group = groupMap.get(key);
    group.rowIndices.push(item.index);
    item.group = group;
  }

  const groups = [...groupMap.values()];
  let rulePartUnionMatchesWhole = 0;
  let draftGroups = 0;
  for (const group of groups) {
    const items = group.rowIndices
      .map((i) => rowsData[i])
      .sort((a, b) => (a.row.partIndex ?? 0) - (b.row.partIndex ?? 0));
    group.rowIndices = items.map((x) => x.index);
    if (group.isDraft) {
      group.text = items.map((x) => x.text).join("\n");
      const ruleMap = analyzeLayered(group.text);
      group.ruleDraftSet = leafSetFromMap(ruleMap);
      group.ruleTops = ruleMap.tops;
      const partRuleUnion = new Set();
      for (const item of items) {
        for (const l of item.ruleSet) partRuleUnion.add(l);
        for (const l of item.goldSet) group.goldSet.add(l);
        for (const l of item.learnedSet) group.learnedUnion.add(l);
      }
      const same = partRuleUnion.size === group.ruleDraftSet.size && [...partRuleUnion].every((x) => group.ruleDraftSet.has(x));
      if (same) rulePartUnionMatchesWhole++;
      draftGroups++;
      group.goldTops = topsFromSet(group.goldSet);
      group.learnedTops = topsFromSet(group.learnedUnion);
      for (const mode of ALL_MODES) {
        group.draftConfs[mode] = Math.min(...items.map((x) => x.confs[mode]));
      }
    } else {
      const item = items[0];
      group.ruleDraftSet = item.ruleSet;
      group.goldSet = item.goldSet;
      group.learnedUnion = item.learnedSet;
    }
  }
  const drafts = groups
    .filter((g) => g.isDraft)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((g) => {
      const ruleTops = g.ruleTops;
      const goldTops = g.goldTops;
      return {
        id: g.id, domain: rowsData[g.rowIndices[0]].domain, origin: rowsData[g.rowIndices[0]].origin,
        rowIndices: g.rowIndices, goldSet: g.goldSet, goldTops,
        ruleDraftSet: g.ruleDraftSet, ruleTops,
        learnedUnion: g.learnedUnion, learnedTops: g.learnedTops,
        draftConfs: g.draftConfs,
      };
    });
  // Link data into a structure with row references for policy evaluation.
  const draftByGroupId = new Map(drafts.map((d) => [d.id, d]));
  return {
    rowsData, groups, drafts, draftByGroupId,
    validation: {
      draftGroups,
      rulePartUnionMatchesWholeDraft: rulePartUnionMatchesWhole,
      rulePartUnionMismatches: draftGroups - rulePartUnionMatchesWhole,
    },
  };
}

function selectPartSets(data, gate, mode, threshold) {
  const { rowsData, groups, drafts } = data;
  const predPart = new Array(rowsData.length);
  const usedLearned = new Array(rowsData.length).fill(false);
  const acceptedGroup = new Map();
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  if (gate === "draft" || gate === "draft-nonempty") {
    for (const group of groups) {
      const learnedEmpty = group.learnedUnion.size === 0;
      const accepted = gate === "draft-nonempty"
        ? (learnedEmpty || threshold <= 0 || group.draftConfs[mode] >= threshold)
        : (threshold <= 0 || group.draftConfs[mode] >= threshold);
      acceptedGroup.set(group.id, accepted);
      for (const i of group.rowIndices) {
        predPart[i] = accepted ? rowsData[i].learnedSet : rowsData[i].ruleSet;
        usedLearned[i] = accepted;
      }
    }
  } else if (gate === "part") {
    for (let i = 0; i < rowsData.length; i++) {
      const item = rowsData[i];
      const take = threshold <= 0 || item.confs[mode] >= threshold;
      predPart[i] = take ? item.learnedSet : item.ruleSet;
      usedLearned[i] = take;
    }
  } else if (gate === "part-nonempty") {
    for (let i = 0; i < rowsData.length; i++) {
      const item = rowsData[i];
      const take = item.learnedSet.size === 0 || threshold <= 0 || item.confs[mode] >= threshold;
      predPart[i] = take ? item.learnedSet : item.ruleSet;
      usedLearned[i] = take;
    }
  } else if (gate === "part-common") {
    for (let i = 0; i < rowsData.length; i++) {
      const item = rowsData[i];
      if (item.learnedSet.size === 0 || threshold <= 0 || item.confs[mode] >= threshold) {
        predPart[i] = item.learnedSet;
        usedLearned[i] = true;
      } else {
        const common = new Set([...item.learnedSet].filter((l) => item.ruleSet.has(l)));
        if (common.size > 0) {
          predPart[i] = common;
          usedLearned[i] = common.size === item.learnedSet.size;
        } else {
          predPart[i] = item.learnedSet;
          usedLearned[i] = true;
        }
      }
    }
  } else {
    throw new Error(`unknown gate mode: ${gate}`);
  }
  const predDrafts = new Array(drafts.length);
  for (let di = 0; di < drafts.length; di++) {
    const draft = drafts[di];
    if (gate === "draft" || gate === "draft-nonempty") {
      const accepted = acceptedGroup.get(draft.id);
      predDrafts[di] = accepted ? draft.learnedUnion : draft.ruleDraftSet;
    } else {
      const set = new Set();
      for (const i of draft.rowIndices) for (const l of predPart[i]) set.add(l);
      predDrafts[di] = set;
    }
  }
  const learnedRows = usedLearned.filter(Boolean).length;
  let acceptedDrafts = 0, anyLearnedDrafts = 0, fullyLearnedDrafts = 0;
  for (const group of groups) {
    if (!group.isDraft) continue;
    if (gate === "draft" || gate === "draft-nonempty") {
      if (acceptedGroup.get(group.id)) acceptedDrafts++;
    } else {
      const used = group.rowIndices.filter((i) => usedLearned[i]).length;
      if (used > 0) anyLearnedDrafts++;
      if (used === group.rowIndices.length) fullyLearnedDrafts++;
    }
  }
  return {
    predPart, predDrafts,
    nonFallback: {
      learnedPartRows: learnedRows,
      learnedPartShare: round(rowsData.length ? learnedRows / rowsData.length : 0),
      acceptedDrafts: (gate === "draft" || gate === "draft-nonempty") ? acceptedDrafts : anyLearnedDrafts,
      acceptedDraftShare: round(drafts.length ? ((gate === "draft" || gate === "draft-nonempty") ? acceptedDrafts : anyLearnedDrafts) / drafts.length : 0),
      fullyLearnedDrafts: (gate === "draft" || gate === "draft-nonempty") ? acceptedDrafts : fullyLearnedDrafts,
    },
  };
}

function evaluatePolicy(data, policy, { lean = false } = {}) {
  const { rowsData, drafts } = data;
  const { gate, mode, threshold } = policy;
  const sel = selectPartSets(data, gate, mode, threshold);
  const partLeaf = leafMetrics(sel.predPart, rowsData.map((r) => r.goldSet));
  const part = { leaf: partLeaf };
  if (!lean) {
    const predTops = sel.predPart.map((s) => topsFromSet(s));
    part.tops = topsMetrics(predTops, rowsData.map((r) => r.goldTops));
    part.winTieLossVsRule = winTieLossPart(sel.predPart, rowsData.map((r) => r.ruleSet), rowsData.map((r) => r.goldSet));
    part.byOrigin = originBreakdown(rowsData, sel.predPart);
  }
  const draft = evaluateDrafts(drafts, sel.predDrafts);
  return {
    policy: { gate, mode, threshold },
    nonFallback: sel.nonFallback,
    part, draft,
    _sel: sel,
  };
}

function originBreakdown(rowsData, predSets) {
  const out = {};
  for (const origin of [...new Set(rowsData.map((r) => r.origin))].sort()) {
    const idx = rowsData.map((r, i) => (r.origin === origin ? i : -1)).filter((i) => i >= 0);
    const pred = idx.map((i) => predSets[i]);
    const gold = idx.map((i) => rowsData[i].goldSet);
    const rule = idx.map((i) => rowsData[i].ruleSet);
    const leaf = leafMetrics(pred, gold);
    const wtl = winTieLossPart(pred, rule, gold);
    out[origin] = { rows: idx.length, microF1: leaf.micro.f1, exactRate: leaf.exactRate, winTieLossVsRule: wtl };
  }
  return out;
}

function errorAnalysis(data) {
  const { rowsData } = data;
  let learnedBetter = 0, ruleBetter = 0, tied = 0;
  const ruleWins = [];
  let learnedEmpty = 0, learnedEmptyGoldNonEmpty = 0, learnedEmptyRuleNonEmpty = 0, learnedEmptyRuleBetter = 0;
  const leafStats = new Map(ALL_LEAVES.map((l) => [l.label, { ltp: 0, lfp: 0, lfn: 0, rtp: 0, rfp: 0, rfn: 0 }]));
  for (const item of rowsData) {
    const dl = countPair(item.learnedSet, item.goldSet);
    const dr = countPair(item.ruleSet, item.goldSet);
    const el = dl.fp + dl.fn, er = dr.fp + dr.fn;
    if (el < er) learnedBetter++; else if (el > er) { ruleBetter++; if (ruleWins.length < 25) ruleWins.push({
      id: item.row.id, origin: item.origin, text: item.text,
      confMinFired: item.confs["min-fired"], confMaxProb: item.confs["max-prob"],
      gold: [...item.goldSet].sort(), learned: [...item.learnedSet].sort(), rule: [...item.ruleSet].sort(),
    }); } else tied++;
    if (item.learnedSet.size === 0) {
      learnedEmpty++;
      if (item.goldSet.size > 0) learnedEmptyGoldNonEmpty++;
      if (item.ruleSet.size > 0) learnedEmptyRuleNonEmpty++;
      if (er < el) learnedEmptyRuleBetter++;
    }
    for (const l of item.goldSet) {
      const rec = leafStats.get(l);
      if (item.learnedSet.has(l)) rec.ltp++; else rec.lfn++;
      if (item.ruleSet.has(l)) rec.rtp++; else rec.rfn++;
    }
    for (const l of item.learnedSet) if (!item.goldSet.has(l)) leafStats.get(l).lfp++;
    for (const l of item.ruleSet) if (!item.goldSet.has(l)) leafStats.get(l).rfp++;
  }
  const perLeaf = Object.fromEntries([...leafStats.entries()].map(([label, c]) => {
    const pr = (tp, fp, fn) => {
      const p = tp + fp > 0 ? tp / (tp + fp) : 0;
      const r = tp + fn > 0 ? tp / (tp + fn) : 0;
      return {
        support: tp + fn,
        precision: round(p), recall: round(r),
        f1: round(p + r > 0 ? (2 * p * r) / (p + r) : 0),
      };
    };
    return [label, { learned: pr(c.ltp, c.lfp, c.lfn), rule: pr(c.rtp, c.rfp, c.rfn) }];
  }));
  const worstLearnedLeaves = Object.entries(perLeaf)
    .filter(([, v]) => v.learned.support >= 5)
    .sort((a, b) => a[1].learned.f1 - b[1].learned.f1)
    .slice(0, 10)
    .map(([label, v]) => ({ label, learnedF1: v.learned.f1, ruleF1: v.rule.f1, support: v.learned.support }));
  return {
    rowWinTieLossLearnedVsRule: { learnedBetter, ties: tied, ruleBetter },
    learnedEmpty: {
      rows: learnedEmpty,
      goldNonEmpty: learnedEmptyGoldNonEmpty,
      ruleFiresOnEmptyLearned: learnedEmptyRuleNonEmpty,
      ruleBeatsLearnedAmongEmpty: learnedEmptyRuleBetter,
    },
    ruleWinsExamples: ruleWins,
    worstLearnedLeaves,
    perLeaf,
  };
}

// ---- Confidence analysis ----
function subsetSummary(rowsData, indices, predSets) {
  if (!indices.length) {
    return { rows: 0, learnedMicroF1: 0, ruleMicroF1: 0, learnedExactRate: 0, ruleExactRate: 0, wins: 0, ties: 0, losses: 0 };
  }
  const gold = indices.map((i) => rowsData[i].goldSet);
  const learned = indices.map((i) => rowsData[i].learnedSet);
  const rule = indices.map((i) => rowsData[i].ruleSet);
  const lm = leafMetrics(learned, gold);
  const rm = leafMetrics(rule, gold);
  let wins = 0, ties = 0, losses = 0;
  const wtl = winTieLossPart(learned, rule, gold);
  wins = wtl.wins; ties = wtl.ties; losses = wtl.losses;
  return {
    rows: indices.length,
    learnedMicroPrecision: lm.micro.precision,
    learnedMicroRecall: lm.micro.recall,
    learnedMicroF1: lm.micro.f1,
    learnedMacroF1: lm.macroF1,
    learnedExactRate: lm.exactRate,
    ruleMicroPrecision: rm.micro.precision,
    ruleMicroRecall: rm.micro.recall,
    ruleMicroF1: rm.micro.f1,
    ruleMacroF1: rm.macroF1,
    ruleExactRate: rm.exactRate,
    learnedBetterThanRule: wins,
    ties,
    learnedWorseThanRule: losses,
  };
}

function confidenceAnalysis(data, policy) {
  const { rowsData } = data;
  const modes = {};
  for (const mode of ALL_MODES) {
    const bins = [];
    for (let b = 0; b < 10; b++) {
      const lo = b / 10, hi = (b + 1) / 10;
      const idx = rowsData
        .map((r, i) => (r.confs[mode] >= lo && (b === 9 ? r.confs[mode] <= hi + 1e-9 : r.confs[mode] < hi) ? i : -1))
        .filter((i) => i >= 0);
      bins.push({ lo, hi, ...subsetSummary(rowsData, idx, null) });
    }
    modes[mode] = bins;
  }
  const threshold = policy.fallbackThreshold;
  const minFired = "min-fired";
  const belowIdx = rowsData.map((r, i) => (r.confs[minFired] < threshold ? i : -1)).filter((i) => i >= 0);
  const aboveIdx = rowsData.map((r, i) => (r.confs[minFired] >= threshold ? i : -1)).filter((i) => i >= 0);
  const disagreeIdx = rowsData.map((r, i) => {
    const a = r.learnedSet, b = r.ruleSet;
    return a.size === b.size && [...a].every((x) => b.has(x)) ? -1 : i;
  }).filter((i) => i >= 0);
  const disagreeBelow = disagreeIdx.filter((i) => rowsData[i].confs[minFired] < threshold);
  const disagreeAbove = disagreeIdx.filter((i) => rowsData[i].confs[minFired] >= threshold);
  return {
    modes,
    thresholdSubsets: {
      mode: minFired,
      threshold,
      below: subsetSummary(rowsData, belowIdx, null),
      above: subsetSummary(rowsData, aboveIdx, null),
    },
    disagreement: {
      rows: disagreeIdx.length,
      learnedBetter: subsetSummary(rowsData, disagreeIdx, null).learnedBetterThanRule,
      ties: subsetSummary(rowsData, disagreeIdx, null).ties,
      learnedWorse: subsetSummary(rowsData, disagreeIdx, null).learnedWorseThanRule,
      belowThreshold: subsetSummary(rowsData, disagreeBelow, null),
      aboveThreshold: subsetSummary(rowsData, disagreeAbove, null),
    },
  };
}

// ---- Paired bootstrap ----
function countsForSets(predSets, goldSets) {
  return predSets.map((pred, i) => countPair(pred, goldSets[i]));
}

function bootstrapMicroDiff(countsA, countsB) {
  const seed = nextSeed();
  return bootstrapStat(countsA.length, (idx) => {
    let a = { tp: 0, fp: 0, fn: 0 }, b = { tp: 0, fp: 0, fn: 0 };
    for (const i of idx) {
      a.tp += countsA[i].tp; a.fp += countsA[i].fp; a.fn += countsA[i].fn;
      b.tp += countsB[i].tp; b.fp += countsB[i].fp; b.fn += countsB[i].fn;
    }
    return microFromCounts(a).f1 - microFromCounts(b).f1;
  }, seed);
}

function bootstrapMeanDiff(a, b) {
  const seed = nextSeed();
  const n = a.length;
  return bootstrapStat(n, (idx) => {
    let sa = 0, sb = 0;
    for (const i of idx) { sa += a[i]; sb += b[i]; }
    return (sa - sb) / n;
  }, seed);
}

function pairedBootstrapPart(data, predA, predB) {
  const goldSets = data.rowsData.map((r) => r.goldSet);
  const countsA = countsForSets(predA, goldSets);
  const countsB = countsForSets(predB, goldSets);
  const exactA = predA.map((s, i) => (countPair(s, goldSets[i]).fp + countPair(s, goldSets[i]).fn === 0 ? 1 : 0));
  const exactB = predB.map((s, i) => (countPair(s, goldSets[i]).fp + countPair(s, goldSets[i]).fn === 0 ? 1 : 0));
  return {
    leafMicroF1: bootstrapMicroDiff(countsA, countsB),
    exactRate: bootstrapMeanDiff(exactA, exactB),
  };
}

function draftErrorValues(drafts, predDrafts) {
  const errs = drafts.map((d, i) => Math.abs(weightedTotal(topsFromSet(predDrafts[i])) - weightedTotal(d.goldTops)));
  return errs;
}

function pairedBootstrapDraft(data, predA, predB) {
  const { drafts } = data;
  const goldSets = drafts.map((d) => d.goldSet);
  const countsA = countsForSets(predA, goldSets);
  const countsB = countsForSets(predB, goldSets);
  const errA = draftErrorValues(drafts, predA);
  const errB = draftErrorValues(drafts, predB);
  const topA = drafts.map((d, i) => {
    const t = topsFromSet(predA[i]);
    return TOP_KEYS.every((k) => Math.abs(t[k] - d.goldTops[k]) <= 5) ? 1 : 0;
  });
  const topB = drafts.map((d, i) => {
    const t = topsFromSet(predB[i]);
    return TOP_KEYS.every((k) => Math.abs(t[k] - d.goldTops[k]) <= 5) ? 1 : 0;
  });
  const sugPA = predA.map((s, i) => suggestionPair(predA[i], drafts[i]));
  const sugPB = predB.map((s, i) => suggestionPair(predB[i], drafts[i]));
  return {
    leafMicroF1: bootstrapMicroDiff(countsA, countsB),
    weightedScoreMAE: bootstrapMeanDiff(errA, errB),
    topToleranceRate: bootstrapMeanDiff(topA, topB),
    suggestionPrecisionAt3: bootstrapMeanDiff(sugPA.map((x) => x.p), sugPB.map((x) => x.p)),
    suggestionRecallAt3: bootstrapMeanDiff(sugPA.map((x) => x.r), sugPB.map((x) => x.r)),
  };
}

function suggestionPair(predSet, draft) {
  const gaps = ALL_LEAVES.filter((l) => !l.conditional && !draft.goldSet.has(l.label)).map((l) => l.label);
  const gapSet = new Set(gaps);
  const missing = mapFromSet(predSet).missing.slice(0, 3).map((m) => m.leaf);
  const hits = missing.filter((x) => gapSet.has(x));
  return {
    p: hits.length / 3,
    r: gaps.length ? new Set(hits).size / gaps.length : 0,
  };
}

// ---- Selection on dev split ----
function runSweep(data) {
  const sweep = [];
  for (const mode of ALL_MODES) {
    for (const gate of ["draft", "part", "draft-nonempty", "part-nonempty", "part-common"]) {
      for (const threshold of THRESHOLD_GRID) {
        const ev = evaluatePolicy(data, { gate, mode, threshold }, { lean: true });
        const ruleDraftLeafF1 = ev.draft.leaf.micro.f1;
        sweep.push({
          gate, mode, threshold,
          partMicroF1: ev.part.leaf.micro.f1,
          partMicroPrecision: ev.part.leaf.micro.precision,
          partMicroRecall: ev.part.leaf.micro.recall,
          partMacroF1: ev.part.leaf.macroF1,
          partExactRate: ev.part.leaf.exactRate,
          draftLeafMicroF1: ev.draft.leaf.micro.f1,
          draftLeafPrecision: ev.draft.leaf.micro.precision,
          draftLeafRecall: ev.draft.leaf.micro.recall,
          draftLeafMacroF1: ev.draft.leaf.macroF1,
          draftExactSetRate: ev.draft.leaf.exactRate,
          draftWeightedScoreMAE: ev.draft.tops.weightedScoreMAE,
          draftTopWithinRate: ev.draft.tops.allTopsWithinRate,
          draftExactTopsRate: ev.draft.tops.exactTopsRate,
          draftSuggestionPrecisionAt3: ev.draft.suggestions.meanPrecisionAt3,
          draftSuggestionRecallAt3: ev.draft.suggestions.meanRecallAt3,
          learnedPartShare: ev.nonFallback.learnedPartShare,
          acceptedDraftShare: ev.nonFallback.acceptedDraftShare,
          draftWins: ev.draft.winTieLossVsRule.wins,
          draftTies: ev.draft.winTieLossVsRule.ties,
          draftLosses: ev.draft.winTieLossVsRule.losses,
          ruleDraftLeafF1,
        });
      }
    }
  }
  return sweep;
}

function selectPolicyFromDev(devEval) {
  const rulePartF1 = devEval.headline.rule.part.leaf.micro.f1;
  const ruleDraftLeafF1 = devEval.headline.rule.draft.leaf.micro.f1;
  const ruleDraftMae = devEval.headline.rule.draft.tops.weightedScoreMAE;
  const candidates = devEval.sweep.filter((s) =>
    s.partMicroF1 > rulePartF1 + 1e-9
    && s.draftLeafMicroF1 >= ruleDraftLeafF1 - 1e-9
    && s.draftWeightedScoreMAE <= ruleDraftMae + 1e-9);
  candidates.sort((a, b) =>
    b.partMicroF1 - a.partMicroF1
    || b.draftLeafMicroF1 - a.draftLeafMicroF1
    || a.draftWeightedScoreMAE - b.draftWeightedScoreMAE
    || b.threshold - a.threshold
    || (a.gate === "part" ? -1 : 1)
    || a.mode.localeCompare(b.mode));
  if (!candidates.length) {
    return { found: false, policy: null, topCandidates: [] };
  }
  const best = candidates[0];
  const policy = { gate: best.gate === "part" && best.threshold <= 0 ? "draft" : best.gate, mode: best.mode, threshold: best.threshold };
  return {
    found: true,
    policy,
    selectedSweepRow: best,
    candidateCount: candidates.length,
    selectionRule: "Among dev-sweep candidates that improve part-level leaf micro F1 over rule tier, do not lower draft leaf micro F1, and do not raise draft mean weighted error, pick the highest part micro F1, then draft micro F1, then lowest draft weighted error, then higher threshold.",
    topCandidates: candidates.slice(0, 10),
  };
}

// ---- Headline evaluation ----
function headlineForSplit(data, policy, selectedPolicy) {
  const { rowsData, drafts } = data;
  const rulePart = rowsData.map((r) => r.ruleSet);
  const ruleDraft = drafts.map((d) => d.ruleDraftSet);
  const learnedPart = rowsData.map((r) => r.learnedSet);
  const learnedDraft = drafts.map((d) => d.learnedUnion);

  const base = evaluatePolicy(data, { gate: "draft", mode: "min-fired", threshold: 0 });
  const calibratedPolicy = { gate: "draft", mode: policy.confidenceMode ?? "min-fired", threshold: policy.fallbackThreshold };
  const calibrated = evaluatePolicy(data, calibratedPolicy);
  const selected = selectedPolicy ? evaluatePolicy(data, selectedPolicy) : null;

  // Oracle at row level (symmetric difference, ties rule) and draft level (weighted error, ties rule).
  const oraclePartPred = rowsData.map((r) => {
    const el = countPair(r.learnedSet, r.goldSet);
    const er = countPair(r.ruleSet, r.goldSet);
    return (el.fp + el.fn) < (er.fp + er.fn) ? r.learnedSet : r.ruleSet;
  });
  const oracleDraftPred = drafts.map((d) => {
    const learnedErr = Math.abs(weightedTotal(d.learnedTops) - weightedTotal(d.goldTops));
    const ruleErr = Math.abs(weightedTotal(d.ruleTops) - weightedTotal(d.goldTops));
    return learnedErr < ruleErr - 1e-9 ? d.learnedUnion : d.ruleDraftSet;
  });
  const oracle = {
    policy: { gate: "oracle", mode: "oracle", threshold: null },
    note: "oraclePart picks lower symmetric leaf error per row; oracleDraft picks lower weighted score error per draft; ties prefer rule tier.",
    part: (() => {
      const leaf = leafMetrics(oraclePartPred, rowsData.map((r) => r.goldSet));
      const predTops = oraclePartPred.map((s) => topsFromSet(s));
      return {
        leaf,
        tops: topsMetrics(predTops, rowsData.map((r) => r.goldTops)),
        winTieLossVsRule: winTieLossPart(oraclePartPred, rulePart, rowsData.map((r) => r.goldSet)),
        byOrigin: originBreakdown(rowsData, oraclePartPred),
      };
    })(),
    draft: evaluateDrafts(drafts, oracleDraftPred),
  };

  const strip = (ev) => (ev ? { policy: ev.policy, nonFallback: ev.nonFallback, part: ev.part, draft: ev.draft } : null);
  const ruleFull = {
    policy: { gate: "rule" },
    part: {
      leaf: leafMetrics(rulePart, rowsData.map((r) => r.goldSet)),
      tops: topsMetrics(rowsData.map((r) => r.ruleTops), rowsData.map((r) => r.goldTops)),
      byOrigin: originBreakdown(rowsData, rulePart),
    },
    draft: evaluateDrafts(drafts, ruleDraft),
  };
  const learnedOnlyFull = {
    policy: { gate: "learned-only" },
    nonFallback: base.nonFallback,
    part: base.part,
    draft: base.draft,
  };

  const out = {
    rule: ruleFull,
    learnedOnly: learnedOnlyFull,
    calibrated: strip(calibrated),
    oracle,
  };
  if (selected) out.selected = strip(selected);
  out.bootstrap = {};
  const pRule = rulePart;
  const pLearned = learnedPart;
  const pCal = calibrated._sel.predPart;
  const pSel = selected ? selected._sel.predPart : null;
  const dRule = ruleDraft;
  const dLearned = learnedDraft;
  const dCal = calibrated._sel.predDrafts;
  const dSel = selected ? selected._sel.predDrafts : null;
  const mk = (label, pa, pb, da, db) => {
    out.bootstrap[label] = {
      part: pairedBootstrapPart(data, pa, pb),
      draft: pairedBootstrapDraft(data, da, db),
    };
  };
  mk("calibratedVsRule", pCal, pRule, dCal, dRule);
  mk("learnedOnlyVsRule", pLearned, pRule, dLearned, dRule);
  if (pSel) {
    mk("selectedVsRule", pSel, pRule, dSel, dRule);
    mk("selectedVsLearnedOnly", pSel, pLearned, dSel, dLearned);
  }
  out._sets = { rulePart, ruleDraft, learnedPart, learnedDraft, calibratedPart: pCal, calibratedDraft: dCal, selectedPart: pSel, selectedDraft: dSel };
  return out;
}

// ---- Frozen fixture evaluation ----
async function evaluateFrozenFixtures(embedder, model, policy, selectedPolicy) {
  const draftsDoc = loadJson(join(FIX, "drafts.json"));
  const goldDoc = loadJson(join(FIX, "gold.json"));
  const fiveAxisCases = readFileSync(resolve(ROOT, "scripts/five-axis-cases.jsonl"), "utf8")
    .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
  const v3hTruth = loadJson(resolve(ROOT, "scripts/grader-pathology-v3h-truth.json"));

  const units = [];
  for (const c of fiveAxisCases) {
    units.push({
      id: `case:${c.id}`, kind: "cascade", text: c.draft,
      truthTops: v3hTruth.cases[c.id].top, goldSet: null,
    });
  }
  for (const d of draftsDoc.drafts) {
    const goldSet = leafSetFromMap({ labels: goldDoc.drafts[d.id].goldLabels });
    units.push({
      id: `study:${d.id}`, kind: "study", text: d.draft,
      truthTops: deriveTops(goldDoc.drafts[d.id].goldLabels), goldSet,
    });
  }

  const partTexts = [];
  const unitParts = [];
  for (const unit of units) {
    const parts = splitDraftParts(unit.text);
    const indexList = [];
    for (const part of parts) {
      const idx = partTexts.length;
      partTexts.push(part.text);
      indexList.push(idx);
    }
    unitParts.push({ parts, indexList });
  }
  const vectors = await embedder.embed(partTexts);
  const partInfo = partTexts.map((text, i) => {
    const scored = scorePartWithFeatures(model, augmentFeatureVector(vectors[i], [], "embedding"), policy);
    const confs = {};
    for (const mode of CONFIDENCE_MODES) confs[mode] = partConfidence(scored, mode).confidence;
    confs[MAX_PROB] = scored.fired.length ? Number(scored.maxLeafGatedProb.toFixed(4)) : 0;
    return {
      text,
      learnedSet: new Set(scored.fired.map((f) => f.label)),
      ruleSet: ruleLeafSet(text),
      confs,
    };
  });

  const prepared = units.map((unit, ui) => {
    const parts = unitParts[ui].indexList.map((idx) => partInfo[idx]);
    const ruleMap = analyzeLayered(unit.text);
    const ruleSet = leafSetFromMap(ruleMap);
    const learnedSet = new Set(parts.flatMap((p) => [...p.learnedSet]));
    const draftConfs = {};
    for (const mode of ALL_MODES) draftConfs[mode] = Math.min(...parts.map((p) => p.confs[mode]));
    return { ...unit, parts, ruleMap, ruleSet, learnedSet, draftConfs };
  });

  const topsFor = (unit, set) => topsFromSet(set);
  const bag = (unit, set, ruleSetForWtl) => {
    const tops = topsFor(unit, set);
    const weightedError = Math.abs(weightedTotal(tops) - weightedTotal(unit.truthTops));
    const topWithin = TOP_KEYS.every((k) => Math.abs(tops[k] - unit.truthTops[k]) <= 5);
    const topPairsOk = TOP_KEYS.filter((k) => Math.abs(tops[k] - unit.truthTops[k]) <= 5).length;
    const exactTops = TOP_KEYS.every((k) => tops[k] === unit.truthTops[k]);
    let leaf = null;
    if (unit.goldSet) {
      leaf = leafMetrics([set], [unit.goldSet]);
    }
    return { set, tops, weightedError, topWithin, topPairsOk, exactTops, leaf, ruleSetForWtl };
  };

  const armsFromSets = (setsByPolicy, nonFallbackById) => {
    const bags = prepared.map((u, i) => bag(u, setsByPolicy[i]));
    const topPairs = bags.reduce((s, b) => s + b.topPairsOk, 0);
    const allWithin = bags.filter((b) => b.topWithin).length;
    const exactTops = bags.filter((b) => b.exactTops).length;
    const weightedAbs = bags.reduce((s, b) => s + b.weightedError, 0);
    const studyIdx = prepared.map((u, i) => (u.goldSet ? i : -1)).filter((i) => i >= 0);
    const studyPred = studyIdx.map((i) => setsByPolicy[i]);
    const studyGold = studyIdx.map((i) => prepared[i].goldSet);
    const studyLeaf = leafMetrics(studyPred, studyGold);
    let identical = 0, wins = 0, ties = 0, losses = 0;
    for (let i = 0; i < prepared.length; i++) {
      const predSet = setsByPolicy[i];
      const ruleSet = prepared[i].ruleSet;
      const same = predSet.size === ruleSet.size && [...predSet].every((x) => ruleSet.has(x));
      if (same) identical++;
      const a = bags[i].weightedError;
      const b = Math.abs(weightedTotal(prepared[i].ruleMap.tops) - weightedTotal(prepared[i].truthTops));
      if (a < b - 1e-9) wins++; else if (a > b + 1e-9) losses++; else ties++;
    }
    return {
      n: prepared.length,
      topPairAccuracy: round(topPairs / (prepared.length * 3)),
      allTopsWithinRate: round(allWithin / prepared.length),
      exactTopsRate: round(exactTops / prepared.length),
      weightedScoreMAE: round(weightedAbs / prepared.length),
      studyLeafMicroF1: round(studyLeaf.micro.f1),
      studyLeafMacroF1: round(studyLeaf.macroF1),
      winTieLossVsRuleByWeightedError: { wins, ties, losses },
      leafSetIdenticalToRule: identical,
      nonFallbackCount: nonFallbackById ? nonFallbackById.filter(Boolean).length : null,
      nonFallbackShare: nonFallbackById ? round(nonFallbackById.filter(Boolean).length / prepared.length) : null,
    };
  };

  const ruleSets = prepared.map((u) => u.ruleSet);
  const learnedSets = prepared.map((u) => u.learnedSet);
  const calibratedSets = prepared.map((u) => (u.draftConfs[policy.confidenceMode ?? "min-fired"] >= policy.fallbackThreshold ? u.learnedSet : u.ruleSet));
  const calibratedNonFb = prepared.map((u) => u.draftConfs[policy.confidenceMode ?? "min-fired"] >= policy.fallbackThreshold);
  const oracleSets = prepared.map((u) => {
    const le = Math.abs(weightedTotal(topsFromSet(u.learnedSet)) - weightedTotal(u.truthTops));
    const re = Math.abs(weightedTotal(u.ruleMap.tops) - weightedTotal(u.truthTops));
    return le < re - 1e-9 ? u.learnedSet : u.ruleSet;
  });

  const policySets = (pol) => {
    if (!pol) return null;
    if (pol.gate === "draft" || pol.gate === "draft-nonempty") {
      const nonFb = prepared.map((u) => pol.gate === "draft-nonempty" && u.learnedSet.size === 0
        ? true
        : pol.threshold <= 0 || u.draftConfs[pol.mode] >= pol.threshold);
      const sets = prepared.map((u, i) => (nonFb[i] ? u.learnedSet : u.ruleSet));
      return { sets, nonFb };
    }
    const nonFb = prepared.map((u) => u.parts.some((p) => pol.gate === "part-nonempty" && p.learnedSet.size === 0
      ? true
      : pol.threshold <= 0 || p.confs[pol.mode] >= pol.threshold));
    const sets = prepared.map((u) => {
      const set = new Set();
      for (const p of u.parts) {
        const learnedEmpty = p.learnedSet.size === 0;
        let takeLearned;
        if (pol.gate === "part") takeLearned = pol.threshold <= 0 || p.confs[pol.mode] >= pol.threshold;
        else if (pol.gate === "part-nonempty") takeLearned = learnedEmpty || pol.threshold <= 0 || p.confs[pol.mode] >= pol.threshold;
        else takeLearned = learnedEmpty || pol.threshold <= 0 || p.confs[pol.mode] >= pol.threshold;
        if (takeLearned) for (const l of p.learnedSet) set.add(l);
        else if (pol.gate === "part-common") {
          const common = [...p.learnedSet].filter((l) => p.ruleSet.has(l));
          if (common.length > 0) for (const l of common) set.add(l);
          else for (const l of p.learnedSet) set.add(l);
        } else for (const l of p.ruleSet) set.add(l);
      }
      return set;
    });
    return { sets, nonFb };
  };

  const selectedPacked = policySets(selectedPolicy);
  const candidates = {
    partMinFired065: policySets({ gate: "part", mode: "min-fired", threshold: 0.65 }),
    partMinFired030: policySets({ gate: "part", mode: "min-fired", threshold: 0.3 }),
    partNonEmpty065: policySets({ gate: "part-nonempty", mode: "min-fired", threshold: 0.65 }),
  };
  const extraArms = {};
  for (const [name, packed] of Object.entries(candidates)) {
    if (packed) extraArms[name] = armsFromSets(packed.sets, packed.nonFb);
  }

  return {
    units: prepared.length,
    arms: {
      rule: armsFromSets(ruleSets, null),
      learnedOnly: armsFromSets(learnedSets, prepared.map(() => true)),
      calibrated: armsFromSets(calibratedSets, calibratedNonFb),
      oracle: armsFromSets(oracleSets, null),
      selected: selectedPacked ? armsFromSets(selectedPacked.sets, selectedPacked.nonFb) : null,
      ...extraArms,
    },
    selectedPolicy: selectedPolicy ?? null,
    candidatePolicies: {
      partMinFired065: { gate: "part", mode: "min-fired", threshold: 0.65 },
      partMinFired030: { gate: "part", mode: "min-fired", threshold: 0.3 },
      partNonEmpty065: { gate: "part-nonempty", mode: "min-fired", threshold: 0.65 },
    },
    note: "Frozen evaluation fixtures from the draft-map harness. Oracle selects lower weighted score error per unit with ties to rule.",
  };
}

// ---- Main ----
const artifact = loadJson(MODEL_PATH);
const model = deserializeModel(artifact.model);
const policy = artifact.policy;
const corpus = loadJson(CORPUS_PATH);
const corpusSha = createHash("sha256").update(readFileSync(CORPUS_PATH)).digest("hex");
const embedder = createEmbedder();
await embedder.bootstrap?.();

const splitsToRun = DEV_ONLY ? ["dev"] : ["dev", "confirm"];
const splitData = {};
for (const split of splitsToRun) {
  const rows = corpus.splits[split];
  const embeddings = await embedder.embed(rows.map((r) => r.text));
  splitData[split] = buildSplitData(rows, embeddings, model, policy);
}

const output = {
  meta: {
    generatedAt: new Date().toISOString(),
    mode: "read-only realistic-prompt boundary stress analysis over the frozen model artifact and frozen stress corpus; no training and no live generative model calls",
    artifactPath: "prototype/learned-tier/model/learned-tier-model.json",
    modelHash: artifact.modelHash,
    corpusPath: "prototype/learned-tier/eval/fixtures/stress-prompts.json",
    corpusSha256: corpusSha,
    confidenceModes: ALL_MODES,
    thresholdGrid: THRESHOLD_GRID,
    bootstrap: { resamples: BOOTSTRAP_B, seed: SEED, interval: "95% percentile" },
    policy: {
      confidenceMode: policy.confidenceMode,
      fallbackThreshold: policy.fallbackThreshold,
      alphaDetail: policy.alphaDetail,
      alphaTop: policy.alphaTop,
      leafThreshold: policy.leafThreshold,
    },
    devOnly: DEV_ONLY,
    note: "Dev and confirm are domain-disjoint and template-disjoint synthetic stress splits with new phrasing not present in the v2 corpus. Still synthetic, not real user data. Dev drives policy selection; confirm is locked.",
  },
  splits: {},
};

// Dev split first.
const devData = splitData.dev;
const devHeadline = headlineForSplit(devData, policy, null);
devHeadline.confidenceAnalysis = confidenceAnalysis(devData, policy);
devHeadline.confidenceAnalysis.draftThresholdSubsets = (() => {
  const t = policy.fallbackThreshold;
  const below = devData.drafts.filter((d) => d.draftConfs[policy.confidenceMode ?? "min-fired"] < t);
  const above = devData.drafts.filter((d) => d.draftConfs[policy.confidenceMode ?? "min-fired"] >= t);
  const errOf = (d, arm) => Math.abs(weightedTotal(arm.tops) - weightedTotal(d.goldTops));
  const summarize = (list) => {
    if (!list.length) return { drafts: 0 };
    const ruleLeaf = leafMetrics(list.map((d) => d.ruleDraftSet), list.map((d) => d.goldSet));
    const learnedLeaf = leafMetrics(list.map((d) => d.learnedUnion), list.map((d) => d.goldSet));
    return {
      drafts: list.length,
      ruleLeafMicroF1: ruleLeaf.micro.f1,
      learnedLeafMicroF1: learnedLeaf.micro.f1,
      ruleMeanWeightedError: round(mean(list.map((d) => errOf(d, { tops: d.ruleTops })))),
      learnedMeanWeightedError: round(mean(list.map((d) => errOf(d, { tops: d.learnedTops })))),
    };
  };
  return { threshold: t, mode: policy.confidenceMode, below: summarize(below), above: summarize(above) };
})();
devData.sweep = runSweep(devData);
const selection = selectPolicyFromDev({ headline: devHeadline, sweep: devData.sweep });
const selectedPolicy = selection.policy;

// Recompute dev headline including selected policy.
const devHeadlineSelected = selectedPolicy ? headlineForSplit(devData, policy, selectedPolicy) : null;
devHeadline.selected = devHeadlineSelected?.selected ?? null;
if (devHeadlineSelected) {
  devHeadline.bootstrap.selectedVsRule = devHeadlineSelected.bootstrap.selectedVsRule;
  devHeadline.bootstrap.selectedVsLearnedOnly = devHeadlineSelected.bootstrap.selectedVsLearnedOnly;
  devHeadline._selectedSets = {
    part: devHeadlineSelected._sets.selectedPart,
    draft: devHeadlineSelected._sets.selectedDraft,
  };
}
// Attach selected sets for downstream frozen/summary use.
const devSets = devHeadline._sets;

const sweepForOutput = (sweep) => sweep.map((s) => ({ ...s }));
const stripHeadline = (h) => {
  const out = {
    rule: h.rule,
    learnedOnly: h.learnedOnly,
    calibrated: h.calibrated,
    oracle: h.oracle,
    bootstrap: h.bootstrap,
    confidenceAnalysis: h.confidenceAnalysis,
  };
  if (h.selected) out.selected = h.selected;
  return out;
};
const devOut = stripHeadline(devHeadline);
devOut.thresholdSweep = sweepForOutput(devData.sweep);
devOut.validation = devData.validation;
devOut.errorAnalysis = errorAnalysis(devData);
// Keep selected sets out of serialized JSON, expose metrics only.
output.splits.dev = devOut;

let confirmEval = null;
let frozenEval = await evaluateFrozenFixtures(embedder, model, policy, selectedPolicy);
output.frozenFixtures = frozenEval;
if (!DEV_ONLY) {
  const confirmData = splitData.confirm;
  const confirmHeadline = headlineForSplit(confirmData, policy, selectedPolicy);
  confirmHeadline.confidenceAnalysis = confidenceAnalysis(confirmData, policy);
  confirmHeadline.confidenceAnalysis.draftThresholdSubsets = (() => {
    const t = policy.fallbackThreshold;
    const below = confirmData.drafts.filter((d) => d.draftConfs[policy.confidenceMode ?? "min-fired"] < t);
    const above = confirmData.drafts.filter((d) => d.draftConfs[policy.confidenceMode ?? "min-fired"] >= t);
    const summarize = (list) => {
      if (!list.length) return { drafts: 0 };
      const ruleLeaf = leafMetrics(list.map((d) => d.ruleDraftSet), list.map((d) => d.goldSet));
      const learnedLeaf = leafMetrics(list.map((d) => d.learnedUnion), list.map((d) => d.goldSet));
      const ruleErr = list.map((d) => Math.abs(weightedTotal(d.ruleTops) - weightedTotal(d.goldTops)));
      const learnedErr = list.map((d) => Math.abs(weightedTotal(d.learnedTops) - weightedTotal(d.goldTops)));
      return {
        drafts: list.length,
        ruleLeafMicroF1: ruleLeaf.micro.f1,
        learnedLeafMicroF1: learnedLeaf.micro.f1,
        ruleMeanWeightedError: round(mean(ruleErr)),
        learnedMeanWeightedError: round(mean(learnedErr)),
      };
    };
    return { threshold: t, mode: policy.confidenceMode, below: summarize(below), above: summarize(above) };
  })();
  confirmData.sweep = runSweep(confirmData);
  const confirmOut = stripHeadline(confirmHeadline);
  confirmOut.thresholdSweep = sweepForOutput(confirmData.sweep);
  confirmOut.validation = confirmData.validation;
  confirmOut.errorAnalysis = errorAnalysis(confirmData);
  output.splits.confirm = confirmOut;
  confirmEval = confirmHeadline;
}

// Summary selection block.
const compactCandidate = (c) => c ? ({
  gate: c.gate, mode: c.mode, threshold: c.threshold,
  partMicroF1: c.partMicroF1, partExactRate: c.partExactRate,
  draftLeafMicroF1: c.draftLeafMicroF1, draftWeightedScoreMAE: c.draftWeightedScoreMAE,
  draftTopWithinRate: c.draftTopWithinRate,
  learnedPartShare: c.learnedPartShare, acceptedDraftShare: c.acceptedDraftShare,
}) : null;
output.selection = {
  found: selection.found,
  policy: selectedPolicy,
  selectionRule: selection.selectionRule,
  candidateCount: selection.candidateCount ?? 0,
  selectedSweepRow: compactCandidate(selection.selectedSweepRow ?? null),
  topCandidates: (selection.topCandidates ?? []).map(compactCandidate),
  originalCalibratedPolicy: { gate: "draft", mode: policy.confidenceMode ?? "min-fired", threshold: policy.fallbackThreshold },
};
output.recommendation = (() => {
  if (!confirmEval) {
    return { pending: true, note: "Dev-only preview. Confirm split has not been evaluated." };
  }
  const rule = confirmEval.rule;
  const selected = confirmEval.selected;
  const learned = confirmEval.learnedOnly;
  const cal = confirmEval.calibrated;
  const candidates = selected ? [["selected", selected], ["calibrated", cal], ["learnedOnly", learned]] : [["calibrated", cal], ["learnedOnly", learned]];
  const betterThanRule = selected ? confirmEval.bootstrap.selectedVsRule : null;
  const betterThanLearned = selected ? confirmEval.bootstrap.selectedVsLearnedOnly : null;
  return {
    pending: false,
    selectedPolicy,
    confirmPartMicroF1DeltaVsRule: selected ? round(selected.part.leaf.micro.f1 - rule.part.leaf.micro.f1) : 0,
    confirmDraftMicroF1DeltaVsRule: selected ? round(selected.draft.leaf.micro.f1 - rule.draft.leaf.micro.f1) : 0,
    confirmDraftWeightedErrorDeltaVsRule: selected ? round(selected.draft.tops.weightedScoreMAE - rule.draft.tops.weightedScoreMAE) : 0,
    selectedBootstrapVsRule: betterThanRule ?? null,
    selectedBootstrapVsLearnedOnly: betterThanLearned ?? null,
    note: "Quantitative summary for the locked confirm split; see tables and ADR for the decision.",
  };
})();

await embedder.dispose();

const outName = DEV_ONLY ? "stress-realistic-dev.json" : "stress-realistic.json";
const outPath = join(RESULTS_DIR, outName);
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");

const brief = (h) => ({
  rule: { partF1: h.rule.part.leaf.micro.f1, partExact: h.rule.part.leaf.exactRate, draftF1: h.rule.draft.leaf.micro.f1, draftMAE: h.rule.draft.tops.weightedScoreMAE, draftTopWithin: h.rule.draft.tops.allTopsWithinRate },
  learnedOnly: { partF1: h.learnedOnly.part.leaf.micro.f1, partExact: h.learnedOnly.part.leaf.exactRate, draftF1: h.learnedOnly.draft.leaf.micro.f1, draftMAE: h.learnedOnly.draft.tops.weightedScoreMAE, draftTopWithin: h.learnedOnly.draft.tops.allTopsWithinRate },
  calibrated: { partF1: h.calibrated.part.leaf.micro.f1, partExact: h.calibrated.part.leaf.exactRate, draftF1: h.calibrated.draft.leaf.micro.f1, draftMAE: h.calibrated.draft.tops.weightedScoreMAE, draftTopWithin: h.calibrated.draft.tops.allTopsWithinRate, nonFallback: h.calibrated.nonFallback },
  selected: h.selected ? { policy: h.selected.policy, partF1: h.selected.part.leaf.micro.f1, partExact: h.selected.part.leaf.exactRate, draftF1: h.selected.draft.leaf.micro.f1, draftMAE: h.selected.draft.tops.weightedScoreMAE, draftTopWithin: h.selected.draft.tops.allTopsWithinRate, nonFallback: h.selected.nonFallback } : null,
  oracle: { partF1: h.oracle.part.leaf.micro.f1, draftF1: h.oracle.draft.leaf.micro.f1, draftMAE: h.oracle.draft.tops.weightedScoreMAE },
});
console.log(JSON.stringify({
  outPath,
  dev: brief(devHeadline),
  selection: output.selection,
  confirm: confirmEval ? brief(confirmEval) : null,
  bootstrapConfirm: confirmEval ? confirmEval.bootstrap : null,
  frozenFixtures: frozenEval ? frozenEval.arms : null,
  confidenceDevThreshold: devHeadline.confidenceAnalysis.thresholdSubsets,
  confidenceDevDraftThreshold: devHeadline.confidenceAnalysis.draftThresholdSubsets,
  confidenceConfirmThreshold: confirmEval ? confirmEval.confidenceAnalysis.thresholdSubsets : null,
  confidenceConfirmDraftThreshold: confirmEval ? confirmEval.confidenceAnalysis.draftThresholdSubsets : null,
}, null, 2));
