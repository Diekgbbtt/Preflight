/** `npm run benchmark`: rule recall and false alarms on the #3 benchmark set. No model calls. */
import { resolve } from "node:path";
import { format, loadSet, run } from "../core/test/benchmark/rulesBenchmark";

const dir = resolve("core/test/benchmark") // npm runs scripts from the repo root;
const vague = loadSet("vague", dir);
const good = loadSet("good", dir);
console.log(format(run(vague, good), process.argv.includes("--held-out-rules")));
