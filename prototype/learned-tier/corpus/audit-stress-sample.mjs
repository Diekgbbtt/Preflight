// Stratified blind audit sample for the realistic stress corpus.
// Run from the repository root:
//   node prototype/learned-tier/corpus/audit-stress-sample.mjs
// Writes corpus/audit/stress-blind-sample.json with ids and texts only.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = resolve(HERE, "../eval/fixtures/stress-prompts.json");
const AUDIT_DIR = join(HERE, "audit");
const OUT = join(AUDIT_DIR, "stress-blind-sample.json");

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
  "stress-leaf": 46,
  "stress-directive": 24,
  "stress-scenario-part": 24,
  "stress-brief-part": 16,
  "stress-vague-negative": 8,
};

const selected = [];
const selectedIds = new Set();
let seedCounter = 211;
for (const [origin, quota] of Object.entries(quotas)) {
  const pool = ["dev", "confirm"].flatMap((split) =>
    corpus.splits[split].filter((r) => r.origin === origin).map((r) => ({ ...r, split })));
  const picked = shuffled(pool, 20261224 + seedCounter++).slice(0, quota);
  for (const row of picked) {
    selected.push(row);
    selectedIds.add(row.id);
  }
}

// Cover every canonical leaf at least once.
const covered = new Set();
for (const row of selected) for (const leaf of row.leaves) covered.add(leaf);
for (const leaf of ALL_LEAVES.map((l) => l.label)) {
  if (covered.has(leaf)) continue;
  const candidates = ["dev", "confirm"].flatMap((split) =>
    corpus.splits[split].filter((r) => !selectedIds.has(r.id) && r.leaves.includes(leaf)).map((r) => ({ ...r, split })));
  if (candidates.length) {
    const row = shuffled(candidates, 20261224 + seedCounter++)[0];
    selected.push(row);
    selectedIds.add(row.id);
    for (const l of row.leaves) covered.add(l);
  }
}

// Deterministic order: shuffled across ids so the reviewer cannot infer templates.
const ordered = shuffled(selected, 77123).map((row) => ({ id: row.id, split: row.split, text: row.text }));
const doc = {
  meta: {
    created: "2026-12-23",
    purpose: "Independent label audit of the realistic stress corpus (dev and confirm splits).",
    corpusPath: "prototype/learned-tier/eval/fixtures/stress-prompts.json",
    corpusSha256,
    blind: true,
    contents: "Row ids, split and text only. Labels, origin, domain grouping and template provenance are withheld.",
    labelGuide: "prototype/learned-tier/corpus/audit/label-guide.md",
    requestedOutput: "prototype/learned-tier/corpus/audit/stress-independent-labels.json",
    reviewerInstructions: "Label each row using only label-guide.md. Write JSON: {\"labels\": {\"<row id>\": [\"<canonical leaf>\", ...]}} with one entry for every id.",
    quotas,
    totalRows: ordered.length,
  },
  rows: ordered,
};
mkdirSync(AUDIT_DIR, { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n");
console.log(JSON.stringify({
  out: OUT,
  corpusSha256,
  rows: ordered.length,
  bySplit: Object.fromEntries(["dev", "confirm"].map((s) => [s, ordered.filter((r) => r.split === s).length])),
  leavesCovered: covered.size,
  origins: Object.fromEntries(Object.entries(quotas)),
}, null, 2));
