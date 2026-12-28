// Standalone invariant check for the frozen realistic stress corpus.
// Run with: node prototype/learned-tier/corpus/stress-corpus.check.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";
import { validateRowConsent, findSecrets, CONSENT_VERSION } from "./consent.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_PATH = resolve(HERE, "../eval/fixtures/stress-prompts.json");
const V2_PATH = resolve(HERE, "../eval/fixtures/part-corpus.json");
const doc = JSON.parse(readFileSync(CORPUS_PATH, "utf8"));
const v2 = JSON.parse(readFileSync(V2_PATH, "utf8"));
const canonical = new Set(ALL_LEAVES.map((l) => l.label));

assert.equal(doc.meta.version, "1.0");
assert.equal(doc.meta.consentPolicy.version, CONSENT_VERSION);
assert.equal(doc.meta.consentPolicy.mode, "synthetic-owned");
assert.equal(doc.meta.splitPolicy.includes("separate novel template banks"), true);
assert.ok(doc.meta.splitPolicy.includes("disjoint from the v2 templates"));

const rows = ["dev", "confirm"].flatMap((s) => doc.splits[s].map((r) => ({ ...r, split: s })));
assert.equal(rows.length, doc.meta.counts.total);
for (const s of ["dev", "confirm"]) {
  assert.equal(doc.splits[s].length, doc.meta.counts[s]);
  assert.ok(doc.splits[s].length >= 500, `${s} split too small`);
}

const v2Domains = new Set();
for (const split of ["train", "calibration", "test"]) {
  for (const row of v2.splits[split]) v2Domains.add(row.domain);
}
const ids = new Set();
const texts = new Set();
const domains = { dev: new Set(), confirm: new Set() };
const support = Object.fromEntries(ALL_LEAVES.map((l) => [l.label, { dev: 0, confirm: 0 }]));
const origins = {};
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
  assert.ok(row.origin.startsWith("stress-"));
  assert.ok(Array.isArray(row.leaves));
  for (const leaf of row.leaves) {
    assert.equal(canonical.has(leaf), true, `unknown leaf ${leaf} in ${row.id}`);
    support[leaf][row.split]++;
  }
  domains[row.split].add(row.domain);
  assert.equal(v2Domains.has(row.domain), false, `domain ${row.domain} overlaps v2 domains`);
  origins[row.origin] = (origins[row.origin] ?? 0) + 1;
  if (row.draftId) {
    if (!draftIds.has(row.draftId)) draftIds.set(row.draftId, new Set());
    draftIds.get(row.draftId).add(row.id);
  }
}
for (const d of domains.dev) assert.equal(domains.confirm.has(d), false, `dev/confirm domain overlap ${d}`);
for (const s of ["dev", "confirm"]) {
  for (const leaf of ALL_LEAVES) {
    assert.ok(support[leaf.label][s] >= 8, `leaf ${leaf.label} has ${support[leaf.label][s]} support in ${s}`);
  }
  const draftGroups = [...draftIds.entries()].filter(([id]) => id.startsWith(`stress-${s}-`));
  const multi = draftGroups.filter(([, set]) => set.size > 1).length;
  assert.equal(multi, doc.meta.draftCounts[s].multiPart);
  assert.equal(draftGroups.length, doc.meta.draftCounts[s].total);
  assert.ok(multi >= 30, `${s} needs at least 30 multi-part drafts`);
}
for (const origin of ["stress-leaf", "stress-directive", "stress-scenario-part", "stress-brief-part", "stress-vague-negative"]) {
  assert.ok((origins[origin] ?? 0) > 0, `missing origin ${origin}`);
}
assert.equal(doc.meta.leakageGuard.referenceMatchesRemoved, 0);
assert.equal(doc.meta.leakageGuard.v2ExactMatches, 0);
assert.equal(doc.meta.templateNovelty.exactTemplateMatches, 0);
assert.equal(doc.meta.templateNovelty.highSimilarityCount, 0);
assert.ok(doc.meta.leakageGuard.v2NearMatchesOver0_7 <= 5, "too many near matches to v2 rows");

console.log("stress-corpus.check: ok", JSON.stringify({
  rows: rows.length,
  counts: doc.meta.counts,
  domains: { dev: [...domains.dev].sort(), confirm: [...domains.confirm].sort() },
  drafts: doc.meta.draftCounts,
  minLeafSupport: Math.min(...ALL_LEAVES.map((l) => Math.min(support[l.label].dev, support[l.label].confirm))),
  origins,
  v2NearMatches: doc.meta.leakageGuard.v2NearMatchesOver0_7,
}));
