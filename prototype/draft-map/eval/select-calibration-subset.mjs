// Throwaway deterministic selector for the TypeSafe calibration subset.
// Reads the pinned learned-tier calibration split and writes the frozen subset used for calibration.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ALL_LEAVES } from "../draft-map.mjs";

const [sourcePath, outPath] = process.argv.slice(2);
if (!sourcePath || !outPath) {
  console.error("usage: node select-calibration-subset.mjs <source-corpus.json> <out.json>");
  process.exit(1);
}

const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString("utf8"));
if (source?.meta?.version !== "1.0") throw new Error(`expected corpus version 1.0, got ${source?.meta?.version}`);
const rows = source?.splits?.calibration;
if (!Array.isArray(rows)) throw new Error("source corpus has no splits.calibration array");

const byId = (a, b) => a.id.localeCompare(b.id);
const counts = (items, key) => Object.fromEntries(
  [...new Set(items.map((item) => item[key]))].sort().map((value) => [value, items.filter((item) => item[key] === value).length]),
);
const domains = [...new Set(rows.map((row) => row.domain))].sort();
const leafLabels = ALL_LEAVES.map((leaf) => leaf.label);
if (new Set(leafLabels).size !== leafLabels.length) throw new Error("leaf labels are not unique");
const selected = new Map();
const add = (row) => { if (!selected.has(row.id)) selected.set(row.id, row); };

for (const row of rows.filter((r) => r.origin === "vague-negative").sort(byId)) add(row);
for (const row of rows.filter((r) => r.origin === "combo-template").sort(byId)) add(row);

for (const leaf of leafLabels) {
  for (const domain of domains) {
    const candidates = rows
      .filter((r) => r.origin === "leaf-template" && r.domain === domain && r.leaves.includes(leaf))
      .sort(byId);
    if (!candidates.length) throw new Error(`no leaf-template row for ${leaf} in ${domain}`);
    const single = candidates.filter((r) => r.leaves.length === 1 && r.leaves[0] === leaf);
    add((single.length ? single : candidates)[0]);
  }
}

for (const domain of domains) {
  const realistic = rows
    .filter((r) => r.origin === "realistic-template" && r.domain === domain)
    .sort(byId);
  for (let i = 0, taken = 0; i < realistic.length && taken < 20; i += 7, taken++) add(realistic[i]);
}

const subset = [...selected.values()].sort(byId);
const positive = Object.fromEntries(leafLabels.map((leaf) => [leaf, subset.filter((r) => r.leaves.includes(leaf)).length]));
const negative = Object.fromEntries(leafLabels.map((leaf) => [leaf, subset.length - positive[leaf]]));
const lowLeaves = leafLabels.filter((leaf) => positive[leaf] < 2 || negative[leaf] < 2);
if (lowLeaves.length) throw new Error(`subset lacks positive/negative support for: ${lowLeaves.join(", ")}`);

const output = {
  meta: {
    version: "1.0",
    created: "2026-12-23",
    purpose: "Frozen pre-registered calibration subset for the TypeSafe 40-question versus 47-question threshold experiment.",
    source: {
      branch: "feat/draft-map-shallow-heads",
      commit: "01a0e31",
      path: "prototype/learned-tier/eval/fixtures/part-corpus.json",
      version: source.meta.version,
      split: "calibration",
      splitRows: rows.length,
      sha256: createHash("sha256").update(sourceBytes).digest("hex"),
    },
    selectionRule: "calibration-subset-v1: all vague-negative rows; all combo-template rows; for each canonical leaf and each calibration domain, the lowest-id single-leaf leaf-template row (lowest-id leaf-template row if none is single-leaf); for each calibration domain, every 7th realistic-template row by id, capped at 20 rows per domain.",
    counts: {
      rows: subset.length,
      domains: counts(subset, "domain"),
      origins: counts(subset, "origin"),
      leafPositiveMin: Math.min(...Object.values(positive)),
      leafPositiveMax: Math.max(...Object.values(positive)),
      leafNegativeMin: Math.min(...Object.values(negative)),
      leafSupport: Object.fromEntries(leafLabels.map((leaf) => [leaf, { positive: positive[leaf], negative: negative[leaf] }])),
    },
  },
  rows: subset.map((row) => ({
    id: row.id,
    text: row.text,
    domain: row.domain,
    origin: row.origin,
    leaves: row.leaves,
  })),
};

mkdirSync(dirname(resolve(outPath)), { recursive: true });
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ out: resolve(outPath), rows: subset.length, counts: output.meta.counts, subsetSha256: createHash("sha256").update(JSON.stringify(output, null, 2) + "\n").digest("hex") }, null, 2));
