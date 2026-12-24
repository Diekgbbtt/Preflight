// Smoke check for the live draft-map workbench backend and Leaf Evidence UI.
// Run from the repository root:
//   node prototype/draft-map/workbench.check.mjs
import assert from "node:assert/strict";
import { createWorkbenchServer } from "./server.mjs";

const text = "Fix the product search on the Bean & Leaf shop page. Search product names and SKUs (article numbers such as SKU-4471), never product descriptions. Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products. Keep results sorted by popularity. When nothing matches, show \"No products match '<query>'\" with the query the user typed, and a \"Clear search\" button that clears the input and restores the full list.";

const app = createWorkbenchServer({ port: 0, host: "127.0.0.1" });
const address = await app.listen();
const base = `http://${address.host}:${address.port}`;
try {
  const healthRes = await fetch(`${base}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.backend, "local-embedding-shallow-heads");
  assert.equal(health.modelId, "Xenova/all-MiniLM-L6-v2");
  assert.equal(health.modelDtype, "q8");
  assert.equal(health.contract, "embedding-49-shallow-heads");
  assert.equal(health.heads, 49);
  assert.equal(health.leafCount, 40);
  assert.equal(health.fallbackThreshold, 0);
  assert.equal(health.lifecycle, "client-owned");

  const htmlRes = await fetch(`${base}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.ok(html.includes("Leaf Evidence"));
  assert.ok(html.includes("renderLeafEvidence"));
  assert.ok(html.includes("leafEvidence"));
  assert.ok(html.includes("Xenova/all-MiniLM-L6-v2"));
  assert.ok(!html.includes("TypeSafe"));

  const badRes = await fetch(`${base}/api/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(badRes.status, 400);

  const evalRes = await fetch(`${base}/api/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  assert.equal(evalRes.status, 200);
  const map = await evalRes.json();
  assert.equal(map.labeller, "learned-shallow-heads");
  assert.equal(map.fallbackUsed, false);
  assert.equal(map.modelId, "Xenova/all-MiniLM-L6-v2");
  assert.equal(map.modelDtype, "q8");
  assert.ok(map.parts.length > 1);
  assert.ok(map.leafEvidence.length === 40);
  const present = map.leafEvidence.filter((leaf) => leaf.present);
  assert.ok(present.length > 0);
  const partById = new Map(map.parts.map((part) => [part.id, part]));
  let multiPartLeaves = 0;
  for (const leaf of map.leafEvidence) {
    assert.equal(typeof leaf.leaf, "string");
    assert.equal(typeof leaf.detail, "string");
    assert.equal(typeof leaf.present, "boolean");
    assert.ok(leaf.probability === null || (leaf.probability >= 0 && leaf.probability <= 1));
    assert.ok(Array.isArray(leaf.parts));
    if (leaf.present) {
      assert.ok(leaf.parts.length > 0, `${leaf.leaf} is present but has no part evidence`);
      assert.equal(map.labels[leaf.detail].includes(leaf.leaf), true);
    }
    for (const evidence of leaf.parts) {
      const part = partById.get(evidence.partId);
      assert.ok(part, `unknown part id ${evidence.partId}`);
      assert.equal(evidence.text, part.text);
      assert.equal(evidence.start, part.start);
      assert.equal(evidence.end, part.end);
      assert.equal(typeof evidence.rawProb, "number");
      assert.equal(typeof evidence.gatedProb, "number");
      assert.equal(typeof evidence.threshold, "number");
      assert.ok(evidence.gatedProb >= evidence.threshold);
      assert.ok(text.slice(evidence.start, evidence.end).includes(evidence.text.slice(0, 12)));
    }
    if (leaf.parts.length > 1) multiPartLeaves++;
    assert.equal("leafScores" in leaf, false);
  }
  assert.ok(multiPartLeaves > 0, "expected at least one leaf mapped to several parts");
  for (const part of map.parts) {
    assert.equal("leafScores" in part, false);
    assert.equal(typeof part.start, "number");
    assert.equal(typeof part.end, "number");
    assert.ok(text.slice(part.start, part.end) === part.text);
  }
  assert.equal(map.leafEvidence.length, 40);

  const notFound = await fetch(`${base}/missing`);
  assert.equal(notFound.status, 404);
} finally {
  await app.close();
}
const stats = app.backend.engine.stats();
assert.equal(stats.disposed, true);
assert.equal(stats.retainedPartVectors, 0);
console.log("workbench.check: ok", JSON.stringify({
  backend: app.health.backend,
  model: `${app.health.modelId} ${app.health.modelDtype}`,
  heads: app.health.heads,
  leaves: app.health.leafCount,
  mapLabeller: "learned-shallow-heads",
  leafEvidenceRows: 40,
  disposeClean: true,
}));
