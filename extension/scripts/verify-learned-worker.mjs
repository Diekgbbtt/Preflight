// Verifies the built learned-tier worker loads its bundled assets and produces
// a map without any network or external runtime dependency.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const workerPath = join(scriptDir, "..", "dist", "learned-worker.js");
const assetDir = join(scriptDir, "..", "dist", "learned-tier");
const worker = new Worker(workerPath, { workerData: { assetDir } });
const timeout = setTimeout(() => {
  console.error("verify-learned-worker: timed out");
  worker.terminate();
  process.exit(1);
}, 30_000);

const pending = new Map();
let nextId = 1;
worker.on("message", (message) => {
  const resolve = pending.get(message.id);
  if (resolve) {
    pending.delete(message.id);
    resolve(message);
  }
});
const request = (payload) => new Promise((resolve) => {
  const id = nextId++;
  pending.set(id, resolve);
  worker.postMessage({ id, ...payload });
});

try {
  const text = "Fix the product search on the Bean & Leaf shop page. Search product names and SKUs, never product descriptions.";
  const response = await request({ type: "analyze", text });
  assert.equal(response.ok, true, response.error);
  const map = response.map;
  assert.equal(map.labeller, "learned-shallow-heads");
  assert.equal(map.fallbackUsed, false);
  assert.equal(map.rubricVersion, "v4");
  assert.equal(map.modelHash, "b1cb5eb0d71cf4afe709f344b3cf743e6c7644301bf9e1cc3384054f81a426d3");
  assert.equal(map.modelId, "Xenova/all-MiniLM-L6-v2");
  assert.equal(map.modelDtype, "q8");
  assert.equal(map.leafEvidence.length, 40);
  assert.ok(map.parts.length >= 1);
  assert.ok(map.parts.every((part) => !("leafScores" in part)));
  assert.ok(map.evidence.length > 0);
  assert.ok(map.labels.systemContext.includes("Affected area"));
  assert.equal(typeof map.provider.latencyMs, "number");
  const stats = await request({ type: "stats" });
  assert.equal(stats.ok, true);
  assert.ok(stats.stats.partsScored >= 1);
  const dispose = await request({ type: "dispose" });
  assert.equal(dispose.ok, true);
  console.log("verify-learned-worker: ok", JSON.stringify({
    parts: map.parts.length,
    leaves: map.evidence.length,
    leafEvidence: map.leafEvidence.length,
    modelHash: map.modelHash,
  }));
} finally {
  clearTimeout(timeout);
  await worker.terminate().catch(() => undefined);
}
