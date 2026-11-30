import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const holdout = process.argv[2] === "--holdout";
if (process.argv.length !== (holdout ? 3 : 2)) {
  console.error("Usage: npm run benchmark [-- --holdout]");
  process.exit(1);
}

const input = name => readFile(new URL(`../core/benchmark/${name}`, import.meta.url), "utf8");
const [vagueFile, goodFile, bundle] = await Promise.all([
  input("vague-prompts.txt"),
  input("good-prompts.jsonl"),
  build({
    entryPoints: [fileURLToPath(new URL("../core/src/analyze.ts", import.meta.url))],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  }),
]);
const { analyze } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

const vague = vagueFile.split(/\r?\n/).filter(line => line.trim() && !line.startsWith("#"));
const good = goodFile.trim().split(/\r?\n/).map(line => JSON.parse(line).prompt);
const inSplit = prompt => {
  const bucket = createHash("sha256").update("preflight-rule-benchmark-v1:").update(prompt).digest()[0];
  return (bucket < 64) === holdout;
};

function measure(prompts) {
  const examples = prompts.filter(inSplit);
  const rules = new Map();
  let flagged = 0;
  for (const prompt of examples) {
    const result = analyze(prompt);
    if (result.shouldClarify) flagged++;
    for (const rule of new Set(result.findings.map(finding => finding.rule))) {
      rules.set(rule, (rules.get(rule) ?? 0) + 1);
    }
  }
  return { total: examples.length, flagged, rules };
}

function rate(count, total) {
  return `${(100 * count / total).toFixed(1)}% (${count}/${total})`;
}

const positives = measure(vague);
const negatives = measure(good);
console.log(`Rule benchmark (${holdout ? "holdout" : "development"}; no workspace lookup)`);
console.log(`Vague-prompt recall: ${rate(positives.flagged, positives.total)}`);
console.log(`Good-prompt false-alarm rate: ${rate(negatives.flagged, negatives.total)}`);
console.log("\nFinding                         Vague prompts        Good prompts");
for (const rule of [...new Set([...positives.rules.keys(), ...negatives.rules.keys()])].sort()) {
  const recall = rate(positives.rules.get(rule) ?? 0, positives.total);
  const falseAlarms = rate(negatives.rules.get(rule) ?? 0, negatives.total);
  console.log(`${rule.padEnd(32)}${recall.padEnd(21)}${falseAlarms}`);
}
