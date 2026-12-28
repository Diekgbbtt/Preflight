// Standalone v4 constructive-label guard check over both template banks.
// Run with: node prototype/learned-tier/corpus/label-guard.check.mjs
import assert from "node:assert/strict";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";
import { LEAF_FRAMES, DIRECTIVE_FRAMES, SCENARIO_DRAFTS } from "./templates.mjs";
import {
  STRESS_DEV_LEAF_FRAMES, STRESS_CONFIRM_LEAF_FRAMES,
  STRESS_DEV_DIRECTIVES, STRESS_CONFIRM_DIRECTIVES,
  STRESS_DEV_SCENARIOS, STRESS_CONFIRM_SCENARIOS,
  STRESS_DEV_BRIEFS, STRESS_CONFIRM_BRIEFS,
} from "./stress-templates.mjs";
import { v4TemplateViolations } from "./v4-label-guard.mjs";

const canonical = new Set(ALL_LEAVES.map((leaf) => leaf.label));
const entries = [];
function push(key, frame, fallbackLabel) {
  const text = typeof frame === "string" ? frame : frame.text;
  const labels = typeof frame === "string" ? [fallbackLabel] : frame.labels;
  for (const label of labels) assert.equal(canonical.has(label), true, `unknown label ${label} in ${key}`);
  entries.push({ key, text, labels });
}

for (const [leaf, frames] of Object.entries(LEAF_FRAMES)) frames.forEach((frame, i) => push(`leaf:${leaf}:${i + 1}`, frame, leaf));
DIRECTIVE_FRAMES.forEach((frame, i) => push(`directive:${i + 1}`, frame));
SCENARIO_DRAFTS.forEach((scenario) => scenario.parts.forEach((part, i) => push(`scenario:${scenario.id}:p${i + 1}`, part)));

for (const [split, frames] of [["dev", STRESS_DEV_LEAF_FRAMES], ["confirm", STRESS_CONFIRM_LEAF_FRAMES]]) {
  for (const [leaf, list] of Object.entries(frames)) list.forEach((frame, i) => push(`stress-leaf:${split}:${leaf}:${i + 1}`, frame, leaf));
}
for (const [split, list] of [["dev", STRESS_DEV_DIRECTIVES], ["confirm", STRESS_CONFIRM_DIRECTIVES]]) {
  list.forEach((frame, i) => push(`stress-directive:${split}:${i + 1}`, frame));
}
for (const [split, list] of [["dev", STRESS_DEV_SCENARIOS], ["confirm", STRESS_CONFIRM_SCENARIOS]]) {
  for (const scenario of list) scenario.parts.forEach((part, i) => push(`stress-scenario:${split}:${scenario.id}:p${i + 1}`, part));
}
for (const [split, list] of [["dev", STRESS_DEV_BRIEFS], ["confirm", STRESS_CONFIRM_BRIEFS]]) {
  for (const brief of list) brief.parts.forEach((part, i) => push(`stress-brief:${split}:${brief.id}:p${i + 1}`, part));
}

const violations = v4TemplateViolations(entries);
assert.deepEqual(violations, [], `v4 label guard violations:\n- ${violations.join("\n- ")}`);

const labelCounts = Object.fromEntries(ALL_LEAVES.map((leaf) => [leaf.label, 0]));
for (const entry of entries) for (const label of entry.labels) labelCounts[label]++;
const leafFrames = Object.values(LEAF_FRAMES).flat();
for (const leaf of ALL_LEAVES) {
  assert.ok(labelCounts[leaf.label] >= 10, `leaf ${leaf.label} has too few template labels`);
}
console.log("label-guard.check: ok", JSON.stringify({
  templateEntries: entries.length,
  leafFrames: leafFrames.length,
  stressLeafFrames: Object.values(STRESS_DEV_LEAF_FRAMES).flat().length + Object.values(STRESS_CONFIRM_LEAF_FRAMES).flat().length,
  violations: violations.length,
  labels: Object.keys(labelCounts).length,
}));
