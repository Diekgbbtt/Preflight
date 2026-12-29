import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

it("starts the worker without the host's Node flags, so F5's --inspect-brk cannot hold it", async () => {
  const dir = await mkdtemp(join(tmpdir(), "learned-client-"));
  try {
    await build({ entryPoints: [resolve(__dirname, "../src/learned/client.ts")], bundle: true, platform: "node", format: "cjs", outfile: join(dir, "client.js"), logLevel: "silent" });
    await writeFile(join(dir, "worker.js"), 'const { parentPort } = require("node:worker_threads"); parentPort.on("message", (m) => parentPort.postMessage({ id: m.id, ok: true, map: process.execArgv }));');
    await writeFile(join(dir, "host.js"), 'const { LearnedTierClient } = require("./client.js"); new LearnedTierClient({ assetDir: "", workerPath: __dirname + "/worker.js" }).analyzeDraft("x").then((flags) => { console.log(JSON.stringify(flags)); process.exit(0); });');
    // --no-warnings stands in for --inspect-brk: any inherited flag would show up here.
    const flags = await new Promise<string>((ok, fail) => execFile(process.execPath, ["--no-warnings", join(dir, "host.js")], { timeout: 10_000 }, (e, out) => (e ? fail(e) : ok(out.trim()))));
    expect(flags).toBe("[]");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
