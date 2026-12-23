// Throwaway calibration runner for the TypeSafe 40-question versus 47-question experiment.
// Sends both contracts for each frozen calibration row and records raw probabilities only.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_LEAVES, leafKey } from "../draft-map.mjs";
import { ENDPOINT, MODEL_ID, createTypeSafeProvider } from "../typesafe.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const [subsetArg, outArg] = process.argv.slice(2);
const subsetPath = resolve(HERE, subsetArg ?? "fixtures/calibration-subset.json");
const outPath = resolve(HERE, outArg ?? "results/calibration-probabilities.json");
const subsetBytes = readFileSync(subsetPath);
const subsetDoc = JSON.parse(subsetBytes.toString("utf8"));
const rows = subsetDoc.rows;
if (!Array.isArray(rows) || !rows.length) throw new Error("calibration subset has no rows");

const leafByLabel = new Map(ALL_LEAVES.map((leaf) => [leaf.label, leaf]));
const provider40 = createTypeSafeProvider({ includeApplicability: false });
const provider47 = createTypeSafeProvider({ includeApplicability: true });
const results = [];
const startedAt = new Date();

for (let i = 0; i < rows.length; i++) {
  const row = rows[i];
  const goldLeafKeys = row.leaves.map((label) => {
    const leaf = leafByLabel.get(label);
    if (!leaf) throw new Error(`unknown gold leaf label ${label} in ${row.id}`);
    return leafKey(leaf);
  });
  let result40;
  let result47;
  try {
    result40 = await provider40.classify(row.text);
    result47 = await provider47.classify(row.text);
  } catch (error) {
    throw new Error(`calibration row ${row.id} failed: ${error.message}`);
  }
  results.push({
    id: row.id,
    domain: row.domain,
    origin: row.origin,
    goldLeafKeys,
    probabilities40: result40.probabilities,
    probabilities47: result47.probabilities,
    applicability47: result47.applicability,
  });
  if ((i + 1) % 50 === 0 || i + 1 === rows.length) console.error(`calibration progress ${i + 1}/${rows.length}`);
}

const stats40 = provider40.stats();
const stats47 = provider47.stats();
provider40.dispose();
provider47.dispose();
if (stats40.calls !== rows.length || stats47.calls !== rows.length) throw new Error("calibration provider call count mismatch");
if (stats40.failures !== 0 || stats47.failures !== 0) throw new Error("calibration provider failures observed");

const output = {
  meta: {
    generatedAt: new Date().toISOString(),
    startedAt: startedAt.toISOString(),
    mode: "live TypeSafe calibration calls; pinned learned-tier calibration subset; no gate fixtures",
    sourceSubset: subsetArg ?? "eval/fixtures/calibration-subset.json",
    sourceSubsetSha256: createHash("sha256").update(subsetBytes).digest("hex"),
    modelId: MODEL_ID,
    endpoint: ENDPOINT,
    questionSetVersion40: provider40.questionSetVersion,
    questionSetHash40: provider40.questionSetHash,
    questionSetVersion47: provider47.questionSetVersion,
    questionSetHash47: provider47.questionSetHash,
    rows: rows.length,
    calls: stats40.calls + stats47.calls,
    provider40: stats40,
    provider47: stats47,
  },
  rows: results,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({
  out: outPath,
  rows: output.meta.rows,
  calls: output.meta.calls,
  modelId: output.meta.modelId,
  questionSetVersion40: output.meta.questionSetVersion40,
  questionSetVersion47: output.meta.questionSetVersion47,
  provider40: output.meta.provider40,
  provider47: output.meta.provider47,
}, null, 2));
