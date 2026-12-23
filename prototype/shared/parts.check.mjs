// Tiny standalone check for the shared deterministic part splitter.
// Run with: node prototype/shared/parts.check.mjs
import assert from "node:assert/strict";
import { splitDraftParts, partContentHash } from "./parts.mjs";

const text = "  First sentence. Second sentence!\n\nThird; fourth";
const parts = splitDraftParts(text);
assert.deepEqual(parts.map((p) => p.id), ["p1", "p2", "p3", "p4"]);
assert.deepEqual(parts.map((p) => p.text), ["First sentence.", "Second sentence!", "Third;", "fourth"]);
for (const p of parts) assert.equal(text.slice(p.start, p.end), p.text);

assert.deepEqual(splitDraftParts("").map((p) => p.text), []);
assert.deepEqual(splitDraftParts("Keep 2.5 seconds as one part.").map((p) => p.text), ["Keep 2.5 seconds as one part."]);
assert.equal(partContentHash("  a\r\nb "), partContentHash("a\nb"));
console.log("parts.check: ok");
