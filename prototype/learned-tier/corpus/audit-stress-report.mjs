// Compare independent audit labels with the frozen stress corpus labels.
// Run from the repository root:
//   node prototype/learned-tier/corpus/audit-stress-report.mjs
// Writes corpus/audit/stress-audit-report.json.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = resolve(HERE, "../eval/fixtures/stress-prompts.json");
const BLIND_PATH = join(HERE, "audit/stress-blind-sample.json");
const LABELS_PATH = join(HERE, "audit/stress-independent-labels.json");
const OUT = join(HERE, "audit/stress-audit-report.json");

const corpusBytes = readFileSync(CORPUS_PATH);
const corpus = JSON.parse(corpusBytes.toString("utf8"));
const blindBytes = readFileSync(BLIND_PATH);
const blind = JSON.parse(blindBytes.toString("utf8"));
const labelsDoc = JSON.parse(readFileSync(LABELS_PATH, "utf8"));
const reviewed = labelsDoc.labels ?? {};
const corpusRows = new Map();
for (const split of ["dev", "confirm"]) {
  for (const row of corpus.splits[split]) corpusRows.set(row.id, row);
}
const canonical = new Map(ALL_LEAVES.map((l) => [l.label.toLowerCase(), l.label]));
function canonicalList(list) {
  if (!Array.isArray(list)) return [];
  const out = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const hit = canonical.get(item.trim().toLowerCase());
    if (hit) out.add(hit);
  }
  return [...out].sort();
}

const leafStats = Object.fromEntries(ALL_LEAVES.map((l) => [l.label, { tp: 0, fp: 0, fn: 0 }]));
const disagreements = [];
let reviewedRows = 0, exactMatches = 0, tp = 0, fp = 0, fn = 0;
const bySplit = {};
const byOrigin = {};
const unknownIds = [];

for (const blindRow of blind.rows) {
  const reviewedLabels = reviewed[blindRow.id];
  if (reviewedLabels === undefined) { unknownIds.push(blindRow.id); continue; }
  const source = corpusRows.get(blindRow.id);
  if (!source) continue;
  reviewedRows++;
  const expected = canonicalList(source.leaves);
  const got = canonicalList(reviewedLabels);
  const expectedSet = new Set(expected);
  const gotSet = new Set(got);
  const missing = expected.filter((l) => !gotSet.has(l));
  const extra = got.filter((l) => !expectedSet.has(l));
  const exact = missing.length === 0 && extra.length === 0;
  if (exact) exactMatches++;
  for (const l of expected) {
    if (gotSet.has(l)) { tp++; leafStats[l].tp++; } else { fn++; leafStats[l].fn++; }
  }
  for (const l of got) {
    if (!expectedSet.has(l)) { fp++; leafStats[l].fp++; }
  }
  for (const [bucket, key] of [[bySplit, blindRow.split], [byOrigin, source.origin]]) {
    if (!bucket[key]) bucket[key] = { rows: 0, exact: 0, tp: 0, fp: 0, fn: 0 };
    const rec = bucket[key];
    rec.rows++;
    if (exact) rec.exact++;
    for (const l of expected) if (gotSet.has(l)) rec.tp++; else rec.fn++;
    for (const l of got) if (!expectedSet.has(l)) rec.fp++;
  }
  if (!exact) disagreements.push({ id: blindRow.id, split: blindRow.split, origin: source.origin, text: blindRow.text, expected, reviewed: got, missing, extra });
}

const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
const perLeaf = Object.fromEntries(Object.entries(leafStats).map(([label, c]) => {
  const p = c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : 0;
  const r = c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : 0;
  return [label, { ...c, support: c.tp + c.fn, precision: Number(p.toFixed(4)), recall: Number(r.toFixed(4)), f1: Number((p + r > 0 ? (2 * p * r) / (p + r) : 0).toFixed(4)) }];
}));
const supportedLeaves = Object.values(perLeaf).filter((v) => v.support > 0);
const macroF1 = supportedLeaves.length ? supportedLeaves.reduce((s, v) => s + v.f1, 0) / supportedLeaves.length : 0;
const summarize = (bucket) => Object.fromEntries(Object.entries(bucket).map(([key, v]) => {
  const p = v.tp + v.fp > 0 ? v.tp / (v.tp + v.fp) : 0;
  const r = v.tp + v.fn > 0 ? v.tp / (v.tp + v.fn) : 0;
  return [key, { rows: v.rows, exactMatches: v.exact, exactRate: Number((v.exact / v.rows).toFixed(4)), microF1: Number((p + r > 0 ? (2 * p * r) / (p + r) : 0).toFixed(4)) }];
}));

const report = {
  meta: {
    created: "2026-12-23",
    corpusPath: "prototype/learned-tier/eval/fixtures/stress-prompts.json",
    corpusSha256: createHash("sha256").update(corpusBytes).digest("hex"),
    blindSampleSha256: createHash("sha256").update(blindBytes).digest("hex"),
    blindSampleRows: blind.rows.length,
    reviewedRows,
    missingReviews: unknownIds,
    reviewer: labelsDoc.meta?.reviewer ?? "independent general subagent (fresh context, blind sample and label guide only)",
    reviewScope: "Independent reviewer saw row ids, split and text only. It did not read stress templates, corpus labels, provenance or training code.",
    corpusSha256MatchesBlind: createHash("sha256").update(corpusBytes).digest("hex") === blind.meta.corpusSha256,
  },
  summary: {
    reviewedRows,
    exactSetMatches: exactMatches,
    exactSetRate: reviewedRows ? Number((exactMatches / reviewedRows).toFixed(4)) : 0,
    micro: {
      tp, fp, fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
    },
    macroF1: Number(macroF1.toFixed(4)),
    supportedLeaves: supportedLeaves.length,
    disagreementCount: disagreements.length,
  },
  bySplit: summarize(bySplit),
  byOrigin: summarize(byOrigin),
  perLeaf,
  disagreements: disagreements.slice(0, 100),
};
writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ out: OUT, summary: report.summary, bySplit: report.bySplit, missingReviews: unknownIds.slice(0, 5) }, null, 2));
