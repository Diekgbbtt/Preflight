// Bundles a TypeScript script with esbuild and runs it: node scripts/run-ts.mjs <script.ts> [args...]
import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
const [entry, ...args] = process.argv.slice(2);
if (!entry) throw new Error("usage: node scripts/run-ts.mjs <script.ts> [args...]");
const dir = await mkdtemp(join(tmpdir(), "preflight-script-"));
try {
  const out = join(dir, "script.mjs");
  await build({ entryPoints: [resolve(entry)], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "warning" });
  const child = spawn(process.execPath, [out, ...args], { stdio: "inherit", env: process.env });
  process.exitCode = await new Promise((resolve, reject) => { child.on("error", reject); child.on("exit", code => resolve(code ?? 1)); });
} finally { await rm(dir, { recursive: true, force: true }); }
