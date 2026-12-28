// Throwaway builder for the reconciled cascade truth overlay.
// Snaps label-free truth bands to the nearest band in the deriveTops codomain (tie upward).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ALL_LEAVES, deriveTops } from "../draft-map.mjs";

const [sourcePath, outPath] = process.argv.slice(2);
if (!sourcePath || !outPath) {
  console.error("usage: node build-reconciled-truth.mjs <v3h-truth.json> <out.json>");
  process.exit(1);
}
const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString("utf8"));
if (!source?.meta?.cases && !source?.cases) throw new Error("source truth has no cases");

const byDetail = Object.fromEntries(["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents", "successCriterions"].map((detail) => [detail, ALL_LEAVES.filter((leaf) => leaf.detail === detail).map((leaf) => leaf.label)]));
const emptyLabels = () => Object.fromEntries(Object.keys(byDetail).map((detail) => [detail, []]));
const achievable = (() => {
  const context = new Set();
  for (let total = 0; total <= byDetail.systemContext.length + byDetail.taskContext.length; total++) {
    const labels = emptyLabels();
    let remaining = total;
    for (const detail of ["systemContext", "taskContext"]) {
      const take = Math.min(remaining, byDetail[detail].length);
      labels[detail] = byDetail[detail].slice(0, take);
      remaining -= take;
    }
    context.add(deriveTops(labels).context);
  }
  const changeReq = new Set();
  for (let mask = 0; mask < 8; mask++) {
    const labels = emptyLabels();
    if (mask & 1) labels.functional = ["Capability", "Beneficiary or applicability"];
    if (mask & 2) labels.target = ["Surface", "What changes there"];
    if (mask & 4) labels.consequents = ["Work order"];
    changeReq.add(deriveTops(labels).changeReq);
  }
  const successCriterions = new Set();
  const proof = byDetail.successCriterions;
  for (let mask = 0; mask < 8; mask++) {
    const labels = emptyLabels();
    labels.successCriterions = proof.filter((_, index) => mask & (1 << index));
    successCriterions.add(deriveTops(labels).successCriterions);
  }
  return {
    context: [...context].sort((a, b) => a - b),
    changeReq: [...changeReq].sort((a, b) => a - b),
    successCriterions: [...successCriterions].sort((a, b) => a - b),
  };
})();

const snap = (axis, value) => {
  const candidates = achievable[axis];
  let best = candidates[0];
  for (const candidate of candidates) {
    const diff = Math.abs(candidate - value);
    const bestDiff = Math.abs(best - value);
    if (diff < bestDiff || (diff === bestDiff && candidate > best)) best = candidate;
  }
  return best;
};

const reconciliations = [];
const cases = {};
const validatedPool = [];
const selfDerivedPool = [];
for (const [id, entry] of Object.entries(source.cases)) {
  const top = {};
  for (const axis of ["context", "changeReq", "successCriterions"]) {
    const from = entry.top[axis];
    const to = snap(axis, from);
    top[axis] = to;
    if (to !== from) reconciliations.push({ case: id, top: axis, from, to, achievableBands: achievable[axis] });
  }
  const selfDerived = /self-derived/i.test(entry.rationale ?? "");
  const pool = selfDerived ? "self-derived" : "validated";
  if (selfDerived) selfDerivedPool.push(id);
  else validatedPool.push(id);
  cases[id] = { pool, top };
}
if (reconciliations.length !== 2) throw new Error(`expected 2 truth-band reconciliations, got ${reconciliations.length}`);
if (validatedPool.length !== 11 || selfDerivedPool.length !== 4) throw new Error(`unexpected pool sizes: ${validatedPool.length} validated, ${selfDerivedPool.length} self-derived`);

const output = {
  meta: {
    version: "1.0",
    created: "2026-12-23",
    source: {
      path: "scripts/grader-pathology-v3h-truth.json",
      sha256: createHash("sha256").update(sourceBytes).digest("hex"),
    },
    reconciliationRule: "Top truths are label-derived bands. A label-free truth band is snapped to the nearest band in the deriveTops codomain, with ties going to the higher band. Other truth values stay unchanged.",
    achievableBands: achievable,
    reconciliations,
    validatedPool,
    selfDerivedPool,
  },
  cases,
};

mkdirSync(dirname(resolve(outPath)), { recursive: true });
writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ out: resolve(outPath), achievable, reconciliations, validatedPool, selfDerivedPool }, null, 2));
