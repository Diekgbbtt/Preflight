import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createCodexProvider } from "../src/codexCli";
import type { ModelProfile } from "../src/model";
import { buildReviewRequest } from "../src/review";

const profile: ModelProfile = { provider: "codex", model: "test-model", thinkingEffort: "high" };
const request = buildReviewRequest("Add a case in @test.py \n'quoted'", "deep", profile.model);
let dir: string;

beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), "preflight-codex-test-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function stub(mode: "valid" | "invalid" | "billed" | "legacy" | "cwd") {
  const cli = path.join(dir, "fake codex");
  const capture = path.join(dir, "capture.json");
  const script = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const stdin = fs.readFileSync(0, "utf8");
const schemaPath = args.includes("--output-schema") ? args[args.indexOf("--output-schema") + 1] : undefined;
const instructions = JSON.parse(args.find(x => x.startsWith("model_instructions_file=")).split("=").slice(1).join("="));
fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify({ args, stdin, cwd: process.cwd(),
  system: fs.readFileSync(instructions, "utf8"),
  schema: schemaPath && JSON.parse(fs.readFileSync(schemaPath, "utf8"))
}));
console.log(JSON.stringify({ type:"item.completed", item:{ type:"agent_message", text:${mode === "cwd"
  ? 'JSON.stringify({ issues: [], questions: [], assumptions: ["You work in " + process.cwd() + "/src."] })'
  : JSON.stringify(
  mode === "invalid" ? "not JSON" : mode === "legacy" ? 'Response: ```json\n{"issues":[]}\n```'
    : '{"issues":[],"questions":[],"assumptions":[]}',
)} } }));
console.log(JSON.stringify({ type:"turn.completed", usage:{ input_tokens:100, cached_input_tokens:75, output_tokens:20,
  cost_usd:${mode === "billed" ? 0.014 : "undefined"} } }));
`;
  await writeFile(cli, script, { mode: 0o755 });
  return { provider: createCodexProvider(profile, { codexPath: "./fake codex", cwd: dir }), capture };
}

it.skipIf(process.platform === "win32")("sends the prompt on stdin and disables automatic project instructions", async () => {
  const { provider, capture } = await stub("valid");
  const result = await provider.complete(request);
  expect(result).toMatchObject({ inputTokens: 100, outputTokens: 20, costUsd: 0 });
  expect(JSON.parse(result.text).questions).toEqual([]);
  const processData = JSON.parse(await readFile(capture, "utf8"));
  expect(processData.stdin).toBe(request.user.replaceAll("@", "@\u200B"));
  expect(processData.args.join(" ")).not.toContain("'quoted'");
  expect(processData.args).toEqual([
    "--ask-for-approval", "never", "exec", "--json", "--ephemeral", "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules",
    "--sandbox", "read-only", "--color", "never", "--disable", "shell_tool", "--disable", "apps", "--disable", "hooks",
    "-c", 'web_search="disabled"', "-c", "project_doc_max_bytes=0", "-c", expect.stringContaining("model_instructions_file="),
    "-c", 'model_reasoning_effort="high"', "--model=test-model", "--output-schema", expect.stringContaining("response-schema.json"), "-",
  ]);
  expect(processData.system).toBe(request.system);
  expect(processData.schema).toEqual(request.responseSchema);
  await expect(readFile(path.join(processData.cwd, "instructions.txt"))).rejects.toMatchObject({ code: "ENOENT" });
});

it.skipIf(process.platform === "win32")("hides the spawn folder in the reply text (#106)", async () => {
  const { provider } = await stub("cwd");
  const result = await provider.complete(request);
  expect(result.text).not.toContain("prompt-preflight-codex-");
  expect(JSON.parse(result.text).assumptions).toEqual(["You work in [project folder]/src."]);
});

it.skipIf(process.platform === "win32")("rejects invalid structured output with a FeedbackError", async () => {
  const { provider } = await stub("invalid");
  await expect(provider.complete(request)).rejects.toMatchObject({ code: "invalid-response" });
});

it.skipIf(process.platform === "win32")("returns a reported cost and accepts JSON text without a schema", async () => {
  const billed = await stub("billed");
  await expect(billed.provider.complete(request)).resolves.toMatchObject({ costUsd: 0.014 });
  const legacy = await stub("legacy");
  await expect(legacy.provider.complete({ ...request, responseSchema: undefined })).resolves.toMatchObject({ inputTokens: 100 });
});

it("maps a missing executable and cancellation to FeedbackError", async () => {
  const provider = createCodexProvider(profile, { codexPath: path.join(dir, "missing") });
  await expect(provider.complete(request)).rejects.toMatchObject({ code: "provider-missing", action: "set-cli-path" });
  await expect(provider.complete(request, AbortSignal.abort())).rejects.toMatchObject({ code: "cancelled" });
});
