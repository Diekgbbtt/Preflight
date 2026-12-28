// Throwaway builder for the whole-draft calibration corpus.
// Groups the pinned learned-tier v2 calibration rows into whole drafts with union gold labels.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_LEAVES } from "../draft-map.mjs";

const [sourcePath, outPath, sourceCommit = "f38f109"] = process.argv.slice(2);
if (!sourcePath || !outPath) {
  console.error("usage: node build-whole-draft-calibration.mjs <part-corpus.json> <out.json> [sourceCommit]");
  process.exit(1);
}
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString("utf8"));
if (source?.meta?.version !== "2.0") throw new Error(`expected corpus version 2.0, got ${source?.meta?.version}`);
const rows = source?.splits?.calibration;
if (!Array.isArray(rows)) throw new Error("source corpus has no splits.calibration array");

const leafByLabel = new Map(ALL_LEAVES.map((leaf) => [leaf.label, leaf]));
const canonicalLabels = ALL_LEAVES.map((leaf) => leaf.label);
const canonicalOrder = new Map(canonicalLabels.map((label, index) => [label, index]));
const grouped = new Map();
for (const row of rows) {
  for (const label of row.leaves) {
    if (!leafByLabel.has(label)) throw new Error(`unknown calibration leaf ${label} in ${row.id}`);
  }
  const key = row.draftId ?? row.id;
  if (!grouped.has(key)) grouped.set(key, []);
  grouped.get(key).push(row);
}
const drafts = [];
for (const [id, parts] of grouped) {
  const sorted = [...parts].sort((a, b) => (a.partIndex ?? 0) - (b.partIndex ?? 0) || a.id.localeCompare(b.id));
  const domains = new Set(sorted.map((row) => row.domain));
  const origins = new Set(sorted.map((row) => row.origin));
  if (domains.size !== 1 || origins.size !== 1) throw new Error(`mixed domain or origin in draft ${id}`);
  const leaves = [...new Set(sorted.flatMap((row) => row.leaves))].sort((a, b) => canonicalOrder.get(a) - canonicalOrder.get(b));
  drafts.push({
    id,
    text: sorted.map((row) => row.text).join("\n"),
    domain: sorted[0].domain,
    origin: sorted[0].origin,
    leaves,
    partCount: sorted.length,
  });
}
drafts.sort((a, b) => a.id.localeCompare(b.id));

const positive = Object.fromEntries(canonicalLabels.map((label) => [label, drafts.filter((draft) => draft.leaves.includes(label)).length]));
const negative = Object.fromEntries(canonicalLabels.map((label) => [label, drafts.length - positive[label]]));
const low = canonicalLabels.filter((label) => positive[label] < 2 || negative[label] < 2);
if (low.length) throw new Error(`whole-draft calibration lacks support for: ${low.join(", ")}`);

const evalTexts = [];
const draftsFixture = JSON.parse(readFileSync(resolve(HERE, "fixtures/drafts.json"), "utf8"));
for (const draft of draftsFixture.drafts) evalTexts.push(draft.draft);
for (const line of readFileSync(resolve(ROOT, "scripts/five-axis-cases.jsonl"), "utf8").split("\n")) {
  if (line.trim() && !line.startsWith("#")) evalTexts.push(JSON.parse(line).draft);
}
const quickExamples = JSON.parse(readFileSync(resolve(HERE, "fixtures/calibration.json"), "utf8"));
for (const example of quickExamples.examples) evalTexts.push(example.draft);
const norm = (text) => String(text).toLowerCase().replace(/\s+/g, " ").trim();
const evalExact = new Set(evalTexts.map((text) => text.trim()));
const evalNormalized = new Set(evalTexts.map(norm));
const overlap = {
  exact: drafts.filter((draft) => evalExact.has(draft.text.trim())).length,
  normalized: drafts.filter((draft) => evalNormalized.has(norm(draft.text))).length,
};
if (overlap.exact || overlap.normalized) throw new Error(`whole-draft corpus overlaps fixtures: ${JSON.stringify(overlap)}`);

const countBy = (key) => Object.fromEntries([...new Set(drafts.map((draft) => draft[key]))].sort().map((value) => [value, drafts.filter((draft) => draft[key] === value).length]));
const multiPart = drafts.filter((draft) => draft.partCount > 1).length;
const output = {
  meta: {
    version: "1.0",
    created: "2026-12-23",
    purpose: "Frozen whole-draft calibration corpus for the TypeSafe reconciliation experiment.",
    source: {
      branch: "feat/draft-map-shallow-heads",
      commit: sourceCommit,
      path: "prototype/learned-tier/eval/fixtures/part-corpus.json",
      version: source.meta.version,
      split: "calibration",
      rows: rows.length,
      sha256: createHash("sha256").update(sourceBytes).digest("hex"),
      leakageGuard: source.meta.leakageGuard ?? null,
    },
    assemblyRule: "Group calibration rows by draftId when present, otherwise treat each row as one draft. Sort parts by partIndex, join part texts with newline, and union gold leaves in canonical rubric order.",
    counts: {
      drafts: drafts.length,
      multiPart,
      singlePart: drafts.length - multiPart,
      domains: countBy("domain"),
      origins: countBy("origin"),
      leafPositiveMin: Math.min(...Object.values(positive)),
      leafPositiveMax: Math.max(...Object.values(positive)),
      leafNegativeMin: Math.min(...Object.values(negative)),
    },
    overlapCheck: { ...overlap, comparedEvaluationTexts: evalTexts.length },
    leafSupport: Object.fromEntries(canonicalLabels.map((label) => [label, { positive: positive[label], negative: negative[label] }])),
  },
  rows: drafts.map(({ id, text, domain, origin, leaves }) => ({ id, text, domain, origin, leaves })),
};
mkdirSync(dirname(resolve(outPath)), { recursive: true });
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ out: resolve(outPath), rows: drafts.length, multiPart, counts: output.meta.counts, overlapCheck: output.meta.overlapCheck }, null, 2));
