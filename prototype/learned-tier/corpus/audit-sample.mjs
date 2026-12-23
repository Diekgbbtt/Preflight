// Deterministic stratified blind audit sample builder.
// Run from the repository root:
//   node prototype/learned-tier/corpus/audit-sample.mjs
// Writes corpus/audit/blind-sample.json with row ids and texts only (no labels,
// no origin, no template provenance) for an independent reviewer.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = resolve(HERE, "../eval/fixtures/part-corpus.json");
const AUDIT_DIR = join(HERE, "audit");
const OUT = join(AUDIT_DIR, "blind-sample.json");

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function shuffled(rows, seed) {
  const rng = seededRandom(seed);
  const arr = [...rows];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const corpusBytes = readFileSync(CORPUS_PATH);
const corpusSha256 = createHash("sha256").update(corpusBytes).digest("hex");
const corpus = JSON.parse(corpusBytes.toString("utf8"));

const quotas = {
  train: { "leaf-realistic": 30, directive: 18, "scenario-part": 9, "vague-negative": 3 },
  calibration: { "leaf-realistic": 15, directive: 9, "scenario-part": 4, "vague-negative": 2 },
  test: { "leaf-realistic": 15, directive: 9, "scenario-part": 4, "vague-negative": 2 },
};

const selected = [];
const selectedIds = new Set();
let seedCounter = 101;
for (const split of ["train", "calibration", "test"]) {
  for (const [origin, quota] of Object.entries(quotas[split])) {
    const pool = corpus.splits[split].filter((r) => r.origin === origin);
    const picked = shuffled(pool, 20261223 + seedCounter++).slice(0, quota);
    for (const row of picked) {
      selected.push(row);
      selectedIds.add(row.id);
    }
  }
}

// Ensure every canonical leaf appears at least once among positive sampled rows.
const covered = new Set();
for (const row of selected) for (const leaf of row.leaves) covered.add(leaf);
for (const leaf of ALL_LEAVES.map((l) => l.label)) {
  if (covered.has(leaf)) continue;
  const candidates = corpus.splits.train.filter((r) => !selectedIds.has(r.id) && r.leaves.includes(leaf));
  if (candidates.length) {
    selected.push(candidates[0]);
    selectedIds.add(candidates[0].id);
  }
}

const rowsOut = selected.map((row) => ({ id: row.id, split: row.split, text: row.text }));
const doc = {
  meta: {
    created: "2026-12-23",
    purpose: "Independent label audit of the realistic learned-tier corpus.",
    corpusPath: "prototype/learned-tier/eval/fixtures/part-corpus.json",
    corpusSha256,
    blind: true,
    contents: "Row ids, split and text only. Labels, origin and template provenance are withheld.",
    labelGuide: "prototype/learned-tier/corpus/audit/label-guide.md",
    requestedOutput: "prototype/learned-tier/corpus/audit/independent-labels.json",
    reviewerInstructions: "Label each row using only label-guide.md. Write JSON: {\"labels\": {\"<row id>\": [\"<canonical leaf>\", ...]}} with one entry for every id.",
    quotas,
    totalRows: rowsOut.length,
  },
  rows: rowsOut,
};
mkdirSync(AUDIT_DIR, { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n");
console.log(JSON.stringify({
  out: OUT,
  corpusSha256,
  rows: rowsOut.length,
  bySplit: Object.fromEntries(["train", "calibration", "test"].map((s) => [s, rowsOut.filter((r) => r.split === s).length])),
  leavesCovered: new Set(selected.flatMap((r) => r.leaves)).size,
}, null, 2));
