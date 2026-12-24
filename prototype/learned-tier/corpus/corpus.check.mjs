// Standalone invariant check for the frozen realistic corpus.
// Run with: node prototype/learned-tier/corpus/corpus.check.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";
import { validateRowConsent, validateConsentRecord, findSecrets, CONSENT_VERSION } from "./consent.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = resolve(HERE, "../eval/fixtures/part-corpus.json");
const doc = JSON.parse(readFileSync(CORPUS_PATH, "utf8"));
const canonical = new Set(ALL_LEAVES.map((l) => l.label));
const labelDetail = new Map(ALL_LEAVES.map((l) => [l.label, l.detail]));

const ruleSnapshotText = readFileSync(resolve(HERE, "../../rule-tier/rubric-snapshot.json"), "utf8");
const draftSnapshotText = readFileSync(resolve(HERE, "../../draft-map/rubric-snapshot.json"), "utf8");
assert.equal(draftSnapshotText, ruleSnapshotText, "rule-tier and draft-map rubric snapshots diverged");
const guidePlain = readFileSync(resolve(HERE, "audit/label-guide.md"), "utf8").replace(/`/g, "");
for (const leaf of ALL_LEAVES) {
  assert.ok(leaf.definition && leaf.countWhen && leaf.exclude && leaf.boundaries, `leaf ${leaf.label} lacks the enriched v4 definition set`);
  assert.ok(guidePlain.includes(`#### ${leaf.label}`), `label guide lacks section for ${leaf.label}`);
  for (const field of ["definition", "countWhen", "exclude", "boundaries", ...(leaf.defectGuard ? ["defectGuard"] : [])]) {
    assert.ok(guidePlain.includes(leaf[field]), `label guide drift for ${leaf.label} ${field}`);
  }
}

assert.equal(doc.meta.version, "2.0");
assert.equal(doc.meta.sourceVersion, "realistic-corpus-v2");
assert.ok(doc.meta.consentPolicy);
assert.equal(doc.meta.consentPolicy.version, CONSENT_VERSION);
assert.equal(doc.meta.consentPolicy.mode, "synthetic-owned");
assert.equal(doc.meta.consentPolicy.rowConsentKind, "synthetic-owned");
assert.equal(doc.meta.splitPolicy.includes("Domain-disjoint splits"), true);

const splits = ["train", "calibration", "test"];
const rows = splits.flatMap((s) => doc.splits[s].map((r) => ({ ...r, split: s })));
assert.equal(rows.length, doc.meta.counts.total);
for (const s of splits) assert.equal(doc.splits[s].length, doc.meta.counts[s]);
assert.equal(rows.length >= 5000 && rows.length <= 11000, true);

const ids = new Set();
const texts = new Set();
const domains = Object.fromEntries(splits.map((s) => [s, new Set()]));
const support = Object.fromEntries(ALL_LEAVES.map((l) => [l.label, { train: 0, calibration: 0, test: 0 }]));
let singleton = 0;
let multiPart = 0;
const draftIds = new Map();
for (const row of rows) {
  assert.equal(ids.has(row.id), false, `duplicate id ${row.id}`);
  ids.add(row.id);
  const norm = row.text.trim().toLowerCase().replace(/\s+/g, " ");
  assert.equal(texts.has(norm), false, `duplicate text ${row.id}`);
  texts.add(norm);
  assert.equal(validateRowConsent(row).valid, true, `consent invalid for ${row.id}`);
  assert.deepEqual(findSecrets(row.text), [], `secret-like text in ${row.id}`);
  assert.equal(row.provenance.templateId.length > 0, true);
  assert.equal(row.provenance.domain, row.domain);
  assert.equal(row.provenance.split, row.split);
  assert.equal(row.origin.length > 0, true);
  assert.ok(Array.isArray(row.leaves));
  for (const leaf of row.leaves) {
    assert.equal(canonical.has(leaf), true, `unknown leaf ${leaf} in ${row.id}`);
    assert.equal(labelDetail.get(leaf) !== undefined, true);
    support[leaf][row.split]++;
  }
  domains[row.split].add(row.domain);
  if (row.draftId) {
    if (!draftIds.has(row.draftId)) draftIds.set(row.draftId, new Set());
    draftIds.get(row.draftId).add(row.id);
  }
}
for (const [draftId, set] of draftIds) {
  if (set.size > 1) multiPart++; else singleton++;
}
for (const s of splits) {
  for (const leaf of ALL_LEAVES) {
    assert.ok(support[leaf.label][s] >= 15, `leaf ${leaf.label} has ${support[leaf.label][s]} support in ${s}`);
  }
}
const domainLists = splits.map((s) => [...domains[s]]);
for (let i = 0; i < domainLists.length; i++) {
  for (let j = 0; j < domainLists.length; j++) {
    if (i === j) continue;
    for (const d of domainLists[i]) assert.equal(domainLists[j].includes(d), false, `domain overlap ${d}`);
  }
}
assert.equal(doc.meta.duplicateIds.length, 0);
assert.equal(doc.meta.duplicateTexts.length, 0);
assert.equal(doc.meta.leakageGuard.thresholdJaccard, 0.7);
assert.ok(doc.meta.leakageGuard.removedCount >= 0);

// Consent validator must reject a row with no consent and a malformed real record.
assert.equal(validateRowConsent({ provenance: {} }).valid, false);
assert.equal(validateConsentRecord({ subjectIdHash: "raw" }).valid, false);

console.log("corpus.check: ok", JSON.stringify({
  rows: rows.length,
  counts: doc.meta.counts,
  domains: domainLists.map((d) => d.length),
  multiPartDrafts: multiPart,
  minLeafSupport: Math.min(...ALL_LEAVES.map((l) => support[l.label].test)),
  leakageRemoved: doc.meta.leakageGuard.removedCount,
}));
