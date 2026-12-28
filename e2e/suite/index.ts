// The VS Code extension-host e2e suite. The launcher mounts the built
// extension, copies the sample workspace, and runs this module.
import * as assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { AgentUsageRecovery, terminalSessionId } from "../../extension/src/agentUsageRecovery";
import { DebugController } from "../../extension/src/debug/controller";
import { NOOP_DEBUG_TRACE } from "../../extension/src/debug/types";
import { JsonlRepository } from "../../extension/src/repository";
import { prepareClaudeSession, sendPrompt } from "../../extension/src/send";
import { PromptPanel, type QuickReviewEngine } from "../../extension/src/panel";
import { PROTOCOL_VERSION } from "../../extension/src/protocol";
import { StudyLog } from "../../extension/src/studyLog";
import type { WorkspaceIndex } from "../../extension/src/workspace";
import { AMENDMENT_NOTE, checkHealth, createClaudeProvider, hashPrompt, mapError, TaskService, type DeepReviewRecord, type Question } from "@prompt-preflight/core";
import {
  assembleContext,
  createFakeCli,
  deepReview,
  folderUri,
  improvedPrompt,
  makeHome,
  promptHash,
  quickReview,
  readSeededSlice,
  repository,
  workspaceRoot,
  workspaceTools,
} from "../facade";

type Test = { name: string; run: () => Promise<void> };
const tests: Test[] = [];
const test = (name: string, run: () => Promise<void>): void => {
  tests.push({ name, run });
};

const FIXTURE_FOLDER = "file:///Users/alice/proj";
const repoRoot = (): string => process.env.PREFLIGHT_E2E_REPO ?? process.cwd();
const fixtureDir = (): string => path.join(repoRoot(), "extension", "test", "fixtures");
const env = (): NodeJS.ProcessEnv => process.env;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function e2eQuickEngine(): QuickReviewEngine {
  return {
    analyzeDraft: async (text: string) => ({
      promptHash: hashPrompt(text),
      rubricVersion: "v3",
      labeller: "learned-shallow-heads",
      featureMode: "embedding",
      modelHash: "e2e-local-model",
      fallbackUsed: false,
      fallbackReason: null,
      parts: [],
      labels: {
        systemContext: [], taskContext: [], functional: [], nonFunctional: [],
        target: [], consequents: [], successCriterions: [],
      },
      evidence: [],
      leafCounts: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
      details: { systemContext: 20, taskContext: 0, functional: 15, nonFunctional: 0, target: 15, consequents: 5, context: 20 },
      proofKinds: [],
      tops: { context: 20, changeReq: 15, successCriterions: 20 },
      score: 88,
      level: "clear",
      assessedBuckets: ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents", "successCriterions"],
      missing: [],
      modelConfidence: 1,
      signals: { leafEvidenceCount: 0, bySignal: {} },
      modelId: "Xenova/all-MiniLM-L6-v2",
      modelDtype: "q8",
      leafEvidence: [],
      provider: { usage: null, latencyMs: 1 },
    } as never),
  };
}

test("W-cascade: the layered walkthrough - the weighted score persists and displays, the deep request targets on it and never re-asks, and the rewrite carries no placeholder", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-wcascade-"));
  // A stateful fake: the first deep round asks one question, the second answers ready; every request is captured.
  const cli = path.join(dir, "fake-claude.mjs");
  const quickReply = JSON.stringify({
    dimensions: { context: 20, changeReq: 15, successCriterions: 20 },
    detail: { systemContext: 15, taskContext: 0, functional: 15, nonFunctional: 0, target: 15, consequents: 0 },
    attributes: {
      systemContext: ["Affected area", "Source of truth", "Workflow position"],
      taskContext: [],
      functional: ["Capability", "Input-output contract"],
      nonFunctional: [],
      target: ["Surface", "What changes there"],
      consequents: [],
      successCriterions: ["Named test or check"],
    },
    confidence: 0.8,
    issues: [],
    questions: [],
  });
  await fs.writeFile(cli, `#!/usr/bin/env node
import fs from "node:fs";
const stateFile = ${JSON.stringify(path.join(dir, "deep-count"))};
const captureFile = ${JSON.stringify(path.join(dir, "requests.jsonl"))};
const systemIndex = process.argv.indexOf("--system-prompt");
const system = systemIndex >= 0 ? process.argv[systemIndex + 1] : "";
let user = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => { user += chunk; });
process.stdin.on("end", () => {
  fs.appendFileSync(captureFile, JSON.stringify({ system: system.slice(0, 400), user }) + "\\n");
  let result;
  if (system.includes("improvedPrompt")) {
    result = { improvedPrompt: "Context: The login flow signs the user in.\\nChange: Fix the login bug.\\nSuccess criterions: A test reproduces the breakage and passes after the fix." };
  } else if (user.includes("<manifest>")) {
    const n = (fs.existsSync(stateFile) ? parseInt(fs.readFileSync(stateFile, "utf8") || "0", 10) : 0) + 1;
    fs.writeFileSync(stateFile, String(n));
    result = n === 1
      ? { issues: [], questions: [{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error"] }], assumptions: [], ready: false }
      : { issues: [], questions: [], assumptions: [], ready: true };
  } else {
    result = ${quickReply};
  }
  process.stdout.write(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 10, output_tokens: 5 }, total_cost_usd: 0.001 }));
});
`, "utf8");
  await fs.chmod(cli, 0o755);

  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = {
    claudePath: config.get<string>("claudePath", "claude"),
    deepModel: config.get<string>("deepModel", "haiku"),
    provider: config.get<string>("provider", "claude"),
    thinkingEffort: config.get<string>("thinkingEffort", "medium"),
    gateSending: config.get<boolean>("gateSending", false),
    sendTo: config.get<string>("sendTo", "terminal"),
    debug: config.get<boolean>("debug", false),
  };
  try {
    await config.update("provider", "claude", vscode.ConfigurationTarget.Global);
    await config.update("deepModel", "haiku", vscode.ConfigurationTarget.Global);
    await config.update("thinkingEffort", "medium", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", true, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);

    const storage = vscode.Uri.file(dir);
    const log = new StudyLog(storage);
    const reviewsRepo = new JsonlRepository<DeepReviewRecord>(path.join(dir, "reviews.jsonl"));
    const questionsRepo = new JsonlRepository<Question>(path.join(dir, "questions.jsonl"));
    const panel = new PromptPanel(storage, { root: workspaceRoot(), context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex,
      log, new JsonlRepository(path.join(dir, "sends.jsonl")), NOOP_DEBUG_TRACE, new AgentUsageRecovery({ storagePath: dir, log }), { reviews: reviewsRepo, questions: questionsRepo, consent: () => null },
      new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl"))), e2eQuickEngine());
    const posted: Array<Record<string, unknown>> = [];
    let receive!: (message: unknown) => Promise<void>;
    panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => { posted.push(m as Record<string, unknown>); return Promise.resolve(true); }, onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);

    // W1: the gated send refreshes the stale score through the quick lane; the score reaches the
    // webview and the send record carries it (the always-on sinks; the score record itself is
    // the opt-in study log's).
    panel.setText("Change the button label from Save to Submit in src/form.ts and update the test; npm test must pass.");
    await sleep(400);
    await receive({ type: "send" });
    await sleep(2000);
    const scoreMessage = [...posted].reverse().find((m) => m.type === "score") as Record<string, unknown> | undefined;
    assert.ok(scoreMessage, "the webview received a score message");
    assert.equal(scoreMessage.state, "scored", "the score state");
    const webviewScore = scoreMessage.score as Record<string, unknown> | null;
    assert.ok(webviewScore, "the webview score carries the report");
    assert.equal(webviewScore.score, 88, "the webview weighted total");
    assert.equal(webviewScore.rubricVersion, "v3", "the layered rubric version");
    const tops = webviewScore.dimensions as Record<string, number>;
    assert.deepEqual(Object.keys(tops).sort(), ["changeReq", "context", "successCriterions"], "the panel receives the three tops");
    const sendRecord = (await new JsonlRepository<Record<string, unknown>>(path.join(dir, "sends.jsonl")).list()).events.at(-1) as Record<string, unknown>;
    assert.ok(sendRecord, "the gated send recorded the send");
    assert.match(String(sendRecord.text), /Change the button label/, "the send record carries the exact sent draft");

    // W2: the deep request targets on the fresh quick score; the answer settles the question; no re-ask.
    await receive({ type: "deepReview" });
    await sleep(500);
    const deepReviews = (await reviewsRepo.list()).events.filter((r) => !("score" in (r as unknown as Record<string, unknown>)));
    assert.equal(deepReviews.length, 1, "one deep review record");
    const asked = (await questionsRepo.list()).events;
    assert.equal(new Set(asked.map((q) => q.id)).size, 1, "one question asked");
    const questionId = asked[0].id;
    await receive({ type: "answers", draftId: (deepReviews[0] as unknown as Record<string, unknown>).draftId, answers: [{ id: questionId, option: 0 }] });
    const afterAnswer = (await questionsRepo.list()).events;
    assert.ok(afterAnswer.some((q) => q.id === questionId && q.answer?.option === 0), "the answer is recorded on the question");
    await sleep(300);
    await receive({ type: "deepReview" });
    await sleep(500);
    const afterRoundTwo = (await reviewsRepo.list()).events.filter((r) => !("score" in (r as unknown as Record<string, unknown>)));
    assert.equal(afterRoundTwo.length, 2, "the second deep review ran");
    const second = afterRoundTwo[1] as unknown as Record<string, unknown>;
    assert.equal(second.ready, true, "the second round reports ready");
    const totalQuestions = new Set((await questionsRepo.list()).events.map((q) => q.id)).size;
    assert.equal(totalQuestions, 1, "the settled question was never re-asked");
    const requests = (await fs.readFile(path.join(dir, "requests.jsonl"), "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l) as { system: string; user: string });
    const deepRequests = requests.filter((r) => r.user.includes("<manifest>"));
    assert.equal(deepRequests.length, 2, "two deep requests captured");
    assert.ok(deepRequests[0].user.includes("<quick-score>"), "the first deep request targets on the fresh quick score");
    assert.ok(deepRequests[1].user.includes("<quick-score>"), "the second deep request still carries the quick score");
    assert.ok(deepRequests[1].user.includes("<qa>"), "the second deep request carries the Q&A history");
    assert.ok(deepRequests[1].user.includes("Redirect"), "the recorded answer reaches the next review");

    // W3: the rewrite copies no placeholder and renders the labeled sections.
    await receive({ type: "improve" });
    await sleep(500);
    const improvedMessage = [...posted].reverse().find((m) => m.type === "improved") as Record<string, unknown> | undefined;
    assert.ok(improvedMessage, "the rewrite reached the webview");
    const improved = improvedMessage.improved as string;
    assert.doesNotMatch(improved, /\[[^\]]+\]/, "the rewrite carries no placeholder");
    for (const section of ["Context:", "Change:", "Success criterions:"]) {
      assert.ok(improved.includes(section), `the ${section} section renders`);
    }
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("deepModel", before.deepModel, vscode.ConfigurationTarget.Global);
    await config.update("provider", before.provider, vscode.ConfigurationTarget.Global);
    await config.update("thinkingEffort", before.thinkingEffort, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("debug", before.debug, vscode.ConfigurationTarget.Global);
  }
});

test("mounts the built extension and declares its commands", async () => {
  const extension = vscode.extensions.getExtension("prompt-preflight.prompt-preflight");
  assert.ok(extension, "the extension is not mounted");
  assert.equal(path.resolve(extension.extensionPath), path.resolve(env().PREFLIGHT_E2E_EXTENSION ?? ""));
  const commands = (extension.packageJSON.contributes?.commands ?? []).map((command: { command: string }) => command.command);
  assert.deepEqual(commands.sort(), [
    "promptPreflight.checkSelection",
    "promptPreflight.clearDebugLog",
    "promptPreflight.clearHistory",
    "promptPreflight.focus",
    "promptPreflight.openDebugLog",
    "promptPreflight.openDebugLogFile",
    "promptPreflight.openStudyLog",
  ]);
});

test("E1: explicit @ file context reaches the bundle without an active editor", async () => {
  const draft = "Fix @src/greet.ts so greet returns Hello. Test: expect greet('A') === 'Hello A'.";
  const bundle = await assembleContext({ draft, qa: [], includeCode: "prompt-files" });
  const entry = bundle.manifest.sources.find((source) => source.source === "prompt-files");
  assert.ok(entry, "prompt-files manifest entry missing");
  assert.equal(entry.included, true);
  assert.equal(entry.omittedReason, undefined);
  const fragment = bundle.fragments.find((item) => item.source === "prompt-files");
  assert.ok(fragment, "prompt-files fragment missing");
  assert.equal(fragment.provenance.path, "src/greet.ts");
  assert.match(fragment.content, /export function greet/);
  for (const removed of ["active-editor", "selection", "open-editors"]) {
    assert.equal(bundle.fragments.some((item) => item.source === removed), false, `${removed} must not be a source`);
  }
});

test("E2: deep review has no score or improved prompt, and the separate action rewrites", async () => {
  const cli = await createFakeCli();
  const quick = await quickReview("Fix the login bug", cli);
  assert.equal(quick?.score, 88, "quick score");
  assert.equal("source" in (quick ?? {}), false, "score has no source field");
  const deep = await deepReview("Fix the login bug", cli);
  assert.equal(deep.questions.length, 1);
  assert.equal("score" in deep, false, "deep review must not score");
  assert.equal("improvedPrompt" in deep, false, "deep review must not carry the improved prompt");
  const improved = await improvedPrompt("Fix the login bug", deep, cli);
  assert.ok(improved, "improved prompt missing");
  assert.doesNotMatch(improved.text, /\[[^\]]+\]/, "the rewrite carries no placeholder");
  assert.match(improved.text, /Success criterions:/);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-reviews-"));
  const reviews = repository<Record<string, unknown>>(path.join(dir, "reviews.jsonl"));
  await reviews.append({
    id: "review-1",
    ts: new Date().toISOString(),
    draftId: "draft-1",
    folderUri: folderUri(),
    ...deep,
  });
  const listed = await reviews.list();
  assert.equal(listed.events.length, 1);
  assert.equal("score" in listed.events[0], false);
  assert.equal("improvedPrompt" in listed.events[0], false);
});

test("E3: consent off excludes @ files without reading them", async () => {
  let read = false;
  const bundle = await assembleContext({
    draft: "Fix @src/greet.ts",
    qa: [],
    includeCode: "off",
    readText: async () => {
      read = true;
      return "";
    },
  });
  assert.equal(read, false, "the source must not read an excluded file");
  const entry = bundle.manifest.sources.find((source) => source.source === "prompt-files");
  assert.ok(entry);
  assert.equal(entry.included, false);
  assert.equal(entry.omittedReason, "excluded");
  assert.equal(bundle.fragments.some((item) => item.source === "prompt-files"), false);
});

test("E4: send records carry the exact text and the shared prompt hash", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-sends-"));
  const sends = repository<Record<string, unknown>>(path.join(dir, "sends.jsonl"));
  const text = "Fix @src/greet.ts so greet returns Hello.";
  const sentAt = new Date().toISOString();
  await sends.append({
    id: "send-1",
    ts: sentAt,
    draftId: "draft-1",
    folderUri: folderUri(),
    text,
    promptHash: promptHash(text),
    target: "terminal",
  });
  const listed = await sends.list();
  assert.equal(listed.events.length, 1);
  assert.equal(listed.events[0].seq, 1);
  assert.equal(listed.events[0].schemaVersion, 1);
  assert.equal(listed.events[0].text, text);
  assert.equal(listed.events[0].promptHash, hashPrompt(text));
  assert.equal(listed.events[0].target, "terminal");
});

test("E5: Claude slice keeps code only for prompt-files", async () => {
  const home = await makeHome();
  const projectDir = path.join(home, ".claude", "projects", "-Users-alice-proj");
  await fs.mkdir(projectDir, { recursive: true });
  const lines = [
    { type: "user", sessionId: "sess-e2e", timestamp: "2026-01-02T10:00:00.000Z", cwd: "/Users/alice/proj", message: { role: "user", content: "Use sk-ant-0123456789abcdefghij and add the helper." } },
    { type: "assistant", sessionId: "sess-e2e", timestamp: "2026-01-02T10:00:05.000Z", cwd: "/Users/alice/proj", message: { role: "assistant", content: [{ type: "text", text: "I will add it.\n\n```ts src/greet.ts\nexport function greet(name: string) {\n  return `Hello ${name}`;\n}\n```\n\n```ts src/other.ts\nexport const other = 1;\n```" }] } },
    { type: "assistant", sessionId: "sess-e2e", timestamp: "2026-01-02T10:00:10.000Z", cwd: "/Users/alice/proj", message: { role: "assistant", content: [{ type: "tool_use", id: "tu-1", name: "Write", input: { file_path: "/Users/alice/proj/src/greet.ts", content: "export function greet() {}" } }] } },
    { type: "user", sessionId: "sess-e2e", timestamp: "2026-01-02T10:00:12.000Z", cwd: "/Users/alice/proj", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu-1", content: "File written.", is_error: false }] } },
  ];
  await fs.writeFile(path.join(projectDir, "sess-e2e.jsonl"), lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  const slice = await readSeededSlice({
    homeDir: home,
    folderUri: FIXTURE_FOLDER,
    includeCode: "prompt-files",
    promptFiles: ["src/greet.ts"],
  });
  assert.equal(slice.provider, "claude");
  assert.equal(slice.changedFiles.join(","), "src/greet.ts");
  const coded = slice.turns.find((turn) => turn.code !== undefined);
  assert.ok(coded, "code turn missing");
  assert.equal(coded.codePath, "src/greet.ts");
  assert.match(coded.code?.join("\n") ?? "", /export function greet/);
  assert.equal(slice.provenance.redactions, 1, "the secret must be redacted once");
  assert.ok(slice.tokens <= 8000);
});

test("E6: real Codex events produce two calls, a failed test and one changed file", async () => {
  const home = await makeHome();
  const sessionDir = path.join(home, ".codex", "sessions", "2026", "04", "10");
  await fs.mkdir(sessionDir, { recursive: true });
  await fs.copyFile(path.join(fixtureDir(), "codex", "session-real-events.jsonl"), path.join(sessionDir, "rollout-e2e.jsonl"));
  const slice = await readSeededSlice({
    homeDir: home,
    folderUri: FIXTURE_FOLDER,
    includeCode: "prompt-files",
    promptFiles: ["src/app.ts"],
  });
  assert.equal(slice.provider, "codex");
  assert.equal(slice.toolCalls.length, 2);
  assert.equal(slice.toolCalls[0].name, "FileChange");
  assert.equal(slice.toolCalls[0].status, "ok");
  assert.equal(slice.toolCalls[1].name, "exec_command");
  assert.equal(slice.toolCalls[1].status, "error");
  assert.equal(slice.testResults[0]?.name, "exec_command npm test");
  assert.equal(slice.testResults[0]?.status, "failed");
  assert.equal(slice.errors[0]?.message, "1 failed, 1 passed");
  assert.equal(slice.changedFiles.join(","), "src/app.ts");
  const coded = slice.turns.find((turn) => turn.code !== undefined);
  assert.ok(coded);
  assert.equal(coded.codePath, "src/app.ts");
  assert.match(coded.code?.join("\n") ?? "", /export const app = 2/);
});

test("E7: the TypeScript language provider returns greet symbols", async () => {
  const uri = vscode.Uri.file(path.join(workspaceRoot(), "src", "greet.ts"));
  await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(uri);
  const { tools } = workspaceTools();
  let symbols = await tools.documentSymbols({ path: "src/greet.ts" });
  for (let attempt = 0; attempt < 40 && symbols.items.length === 0; attempt++) {
    await sleep(250);
    symbols = await tools.documentSymbols({ path: "src/greet.ts" });
  }
  assert.notEqual(symbols.items.length, 0, `no document symbols: ${JSON.stringify(symbols)}`);
  if (symbols.fallback) assert.fail("the TypeScript provider must not fall back to text search");
  assert.ok(symbols.items.some((symbol) => symbol.name === "greet"), "greet symbol missing");
});

test("E8: an absent workspace symbol falls over to the bundled rg", async () => {
  const { tools } = workspaceTools();
  const result = await tools.workspaceSymbols({ query: "MissingNeedle" });
  assert.equal(result.fallback, "text-search", `expected a text-search fallback, got ${JSON.stringify(result)}`);
  if (result.fallback === "text-search") {
    assert.ok(result.items.some((item) => item.path === "src/needle.ts"), `needle match missing: ${JSON.stringify(result)}`);
  }
});

test("E9: a missing CLI maps to provider-missing without a review event", async () => {
  const profile = { provider: "claude" as const, model: "sonnet", thinkingEffort: "high" };
  const provider = createClaudeProvider(profile, { claudePath: "/nonexistent/claude" });
  const health = await checkHealth(provider, profile, "/nonexistent/claude");
  assert.equal(health.ok, false);
  if (!health.ok) {
    assert.equal(health.error.code, "provider-missing");
    assert.equal(health.error.retryable, false);
  }
  try {
    await quickReview("Fix it", "/nonexistent/claude");
    assert.fail("the missing CLI must fail");
  } catch (error) {
    assert.equal(mapError(error).code, "provider-missing");
  }
});

test("E11: real Codex custom tool calls produce one apply_patch and two changed files", async () => {
  const home = await makeHome();
  const sessionDir = path.join(home, ".codex", "sessions", "2026", "05", "11");
  await fs.mkdir(sessionDir, { recursive: true });
  await fs.copyFile(
    path.join(fixtureDir(), "codex", "session-custom-tool.jsonl"),
    path.join(sessionDir, "rollout-e2e-custom.jsonl"),
  );
  const slice = await readSeededSlice({
    homeDir: home,
    folderUri: FIXTURE_FOLDER,
    includeCode: "workspace",
    promptFiles: [],
  });
  assert.equal(slice.provider, "codex");
  assert.equal(slice.toolCalls.length, 1);
  assert.equal(slice.toolCalls[0].name, "apply_patch");
  assert.equal(slice.toolCalls[0].status, "ok");
  assert.equal(slice.changedFiles.join(","), "src/app.ts,src/helper.ts");
});

test("E12: real terminal exit attaches agent counters to an opt-in study send", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-usage-"));
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const changes: Record<string, unknown> = { "studyLog.enabled": true, sendTo: "terminal", gateSending: false, quickReviewOnPause: false };
  const previous = Object.fromEntries(Object.keys(changes).map(key => [key, config.inspect(key)?.globalValue]));
  const oldCli = config.inspect("claudePath")?.globalValue;
  try {
    for (const [key, value] of Object.entries(changes)) await config.update(key, value, vscode.ConfigurationTarget.Global);
    const home = path.join(dir, "home");
    const cwd = workspaceRoot();
    const project = cwd.replace(/[^A-Za-z0-9_-]/g, "-");
    const transcriptDir = path.join(home, ".claude", "projects", project);
    const cli = path.join(dir, "fake-agent");
    await fs.mkdir(transcriptDir, { recursive: true });
    const program = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const sessionId = args[args.indexOf('--session-id') + 1];
fs.writeFileSync(path.join(${JSON.stringify(transcriptDir)}, sessionId + '.jsonl'), JSON.stringify({type:'assistant',sessionId,cwd:${JSON.stringify(cwd)},message:{id:'msg-1',role:'assistant',content:[],usage:{input_tokens:21,output_tokens:8,cache_read_input_tokens:100,cache_creation_input_tokens:40}}}) + '\\n');
`;
    await fs.writeFile(cli, program); await fs.chmod(cli, 0o755);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    let receive!: (m: unknown) => Promise<void>;
    const storage = vscode.Uri.file(dir);
    const log = new StudyLog(storage);
    const panel = new PromptPanel(storage, { root: cwd, context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex, log, new JsonlRepository(path.join(dir, "sends.jsonl")), NOOP_DEBUG_TRACE, new AgentUsageRecovery({ storagePath: dir, log, homeDir: home }), { reviews: new JsonlRepository(path.join(dir, "reviews.jsonl")), questions: new JsonlRepository(path.join(dir, "questions.jsonl")), consent: () => null },
      new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl"))), e2eQuickEngine());
    panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: () => Promise.resolve(true), onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
    const text = "Explain greet in src/greet.ts in one sentence";
    panel.setText(text);
    await receive({ type: "send" });
    let rows: Array<Record<string, any>> = [];
    for (let i = 0; i < 100; i++) {
      rows = (await fs.readFile(log.uri.fsPath, "utf8")).trim().split("\n").map(line => JSON.parse(line));
      if (rows.some(row => row.event === "agent-usage")) break;
      await sleep(100);
    }
    const send = rows.find(row => row.event === "send");
    const usage = rows.find(row => row.event === "agent-usage");
    assert.ok(send); assert.ok(usage, "terminal exit did not produce agent usage");
    assert.equal(usage.sendId, send.sendId); assert.equal(usage.sessionId, send.sessionId);
    assert.equal(send.preflightInputTokens, 0); assert.equal(usage.agentInputTokens, 21, JSON.stringify(usage));
    assert.equal(usage.agentOutputTokens, 8); assert.equal(usage.agentCacheReadTokens, 100); assert.equal(usage.agentCacheCreationTokens, 40);
    const sent = JSON.parse((await fs.readFile(path.join(dir, "sends.jsonl"), "utf8")).trim());
    assert.equal(sent.text, text); assert.equal(sent.sessionId, send.sessionId);
    panel.setText("");
  } finally {
    for (const [key, value] of Object.entries(previous)) await config.update(key, value, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", oldCli, vscode.ConfigurationTarget.Global);
    if (process.env.PREFLIGHT_E2E_KEEP !== "1") await fs.rm(dir, { recursive: true, force: true });
  }
});

test("E13: usage recovery survives recreated services without duplicated counters", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-recovery-"));
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const oldEnabled = config.inspect("studyLog.enabled")?.globalValue;
  try {
    await config.update("studyLog.enabled", true, vscode.ConfigurationTarget.Global);
    const home = path.join(dir, "home");
    const storage = vscode.Uri.file(dir);
    const links = { draftId: "restart-draft", sendId: "restart-send", sessionId: "restart-session" };
    const options = { storagePath: dir, homeDir: home };
    const original = new AgentUsageRecovery({ ...options, log: new StudyLog(storage) });
    await original.track(links, folderUri());
    const project = workspaceRoot().replace(/[^A-Za-z0-9_-]/g, "-");
    const transcriptDir = path.join(home, ".claude", "projects", project);
    await fs.mkdir(transcriptDir, { recursive: true });
    await fs.writeFile(path.join(transcriptDir, "restart-session.jsonl"), JSON.stringify({ type: "assistant", message: { id: "message", usage: { input_tokens: 30, output_tokens: 9, cache_read_input_tokens: 200, cache_creation_input_tokens: 50 } } }) + "\n");
    // New log and collector instances must reconstruct all state from disk.
    const afterRestart = new AgentUsageRecovery({ ...options, log: new StudyLog(storage) });
    await afterRestart.recover(); await afterRestart.recover();
    let rows = await new StudyLog(storage).getEvents();
    assert.equal(rows.length, 1); assert.equal(rows[0].complete, false);
    assert.equal(rows[0].agentInputTokens, 30); assert.equal(rows[0].agentOutputTokens, 9);
    const restoredId = terminalSessionId({ env: { PREFLIGHT_AGENT_SESSION_ID: links.sessionId } });
    assert.equal(restoredId, links.sessionId);
    await afterRestart.closeSession(restoredId!);
    await new AgentUsageRecovery({ ...options, log: new StudyLog(storage) }).recover();
    rows = await new StudyLog(storage).getEvents();
    assert.equal(rows.length, 2); assert.equal(rows[1].complete, true);
    assert.equal(rows[1].sendId, links.sendId); assert.equal(rows[1].agentCacheReadTokens, 200);
  } finally {
    await config.update("studyLog.enabled", oldEnabled, vscode.ConfigurationTarget.Global);
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("E14: debug tracing writes OTel spans and full LLM packets for a real panel review", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = {
    debug: config.get<boolean>("debug", false),
    debugLogDir: config.get<string>("debugLogDir", ""),
    claudePath: config.get<string>("claudePath", "claude"),
    deepModel: config.get<string>("deepModel", "haiku"),
    provider: config.get<string>("provider", "claude"),
    thinkingEffort: config.get<string>("thinkingEffort", "medium"),
    quickReviewOnPause: config.get<boolean>("quickReviewOnPause", true),
  };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-debug-"));
  const cli = await createFakeCli();
  try {
    await config.update("provider", "claude", vscode.ConfigurationTarget.Global);
    await config.update("deepModel", "haiku", vscode.ConfigurationTarget.Global);
    await config.update("thinkingEffort", "medium", vscode.ConfigurationTarget.Global);
    await config.update("quickReviewOnPause", true, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await config.update("debugLogDir", dir, vscode.ConfigurationTarget.Global);
    await config.update("debug", true, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const storage = vscode.Uri.file(dir);
    const debug = new DebugController({
      globalStorageUri: storage,
      globalState: { get: () => true },
      extension: { id: "prompt-preflight.prompt-preflight", packageJSON: { version: "0.1.0" } },
    } as unknown as vscode.ExtensionContext);
    await debug.start();
    try {
      const log = new StudyLog(storage);
      const panel = new PromptPanel(storage, { root: workspaceRoot(), context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex,
        log, new JsonlRepository(path.join(dir, "sends.jsonl")), debug, new AgentUsageRecovery({ storagePath: dir, log }), { reviews: new JsonlRepository(path.join(dir, "reviews.jsonl")), questions: new JsonlRepository(path.join(dir, "questions.jsonl")), consent: () => null },
        new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl"))), e2eQuickEngine());
      let receive!: (message: unknown) => Promise<void>;
      panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: () => Promise.resolve(true), onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
      panel.setText("Explain greet in src/greet.ts in one sentence");
      await receive({ type: "enhance" });
      panel.setText("");
    } finally { await debug.shutdown(); }

    const traceFile = path.join(dir, "llm-trace.jsonl");
    const text = await fs.readFile(traceFile, "utf8");
    const records = text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const logs = records.filter((record) => record.recordType === "log");
    const request = logs.find(
      (record) => (record.attributes as Record<string, unknown>)["event.name"] === "llm.request",
    );
    const response = logs.find(
      (record) => (record.attributes as Record<string, unknown>)["event.name"] === "llm.response",
    );
    assert.ok(request, "llm.request log missing");
    assert.ok(response, "llm.response log missing");
    const requestAttributes = request.attributes as Record<string, unknown>;
    const responseAttributes = response.attributes as Record<string, unknown>;
    assert.equal(requestAttributes["gen_ai.request.model"], "haiku");
    assert.equal(requestAttributes["prompt_preflight.thinking_effort"], "medium");
    assert.equal(requestAttributes["prompt_preflight.generation_method"], "cli");
    assert.equal(requestAttributes["prompt_preflight.timeout_ms"], 120000);
    assert.equal(typeof requestAttributes["llm.request.user"], "string");
    assert.ok(request.traceId, "llm.request traceId missing");
    assert.ok(request.spanId, "llm.request spanId missing");
    assert.equal(responseAttributes["gen_ai.usage.input_tokens"], 10);
    assert.equal(responseAttributes["gen_ai.usage.output_tokens"], 5);
    assert.equal(typeof responseAttributes["llm.response.text"], "string");
    const llmSpan = records.find((record) => record.recordType === "span" && record.name === "llm.call");
    const reviewSpan = records.find((record) => record.recordType === "span" && record.name === "review.deep");
    assert.ok(reviewSpan, "review.deep span missing");
    assert.ok(llmSpan, "llm.call span missing");
    assert.equal(llmSpan.parentSpanId, reviewSpan.spanId);
    assert.equal((reviewSpan.status as { code?: string }).code, "OK");
    assert.ok(!records.some(record => record.recordType === "span" && record.name === "health.check"));
    assert.equal(llmSpan.kind, "CLIENT");
    assert.equal((llmSpan.status as { code?: string }).code, "OK");
    assert.equal(llmSpan.traceId, request.traceId);
    assert.equal(llmSpan.spanId, request.spanId);
  } finally {
    await config.update("debug", before.debug, vscode.ConfigurationTarget.Global);
    await config.update("debugLogDir", before.debugLogDir, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("deepModel", before.deepModel, vscode.ConfigurationTarget.Global);
    await config.update("provider", before.provider, vscode.ConfigurationTarget.Global);
    await config.update("thinkingEffort", before.thinkingEffort, vscode.ConfigurationTarget.Global);
    await config.update("quickReviewOnPause", before.quickReviewOnPause, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E15: a missing CLI fails closed in the panel and the terminal send", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = {
    claudePath: config.get<string>("claudePath", "claude"),
    codexPath: config.get<string>("codexPath", "codex"),
    provider: config.get<string>("provider", "claude"),
    sendTo: config.get<string>("sendTo", "terminal"),
    gateSending: config.get<boolean>("gateSending", false),
  };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-panel-"));
  const storage = vscode.Uri.file(dir);
  const log = new StudyLog(storage);
  const preflightTerminals = () => vscode.window.terminals.filter((terminal) => terminal.name.endsWith("(Preflight)"));
  try {
    await config.update("sendTo", "terminal", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", path.join(dir, "missing-claude"), vscode.ConfigurationTarget.Global);
    await config.update("codexPath", path.join(dir, "missing-codex"), vscode.ConfigurationTarget.Global);
    await sleep(300);
    const panel = new PromptPanel(storage, { root: workspaceRoot(), context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex,
      log, new JsonlRepository(path.join(dir, "sends.jsonl")), NOOP_DEBUG_TRACE, new AgentUsageRecovery({ storagePath: dir, log }),
      { reviews: new JsonlRepository(path.join(dir, "reviews.jsonl")), questions: new JsonlRepository(path.join(dir, "questions.jsonl")), consent: () => null },
      new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl"))), e2eQuickEngine());
    const posted: Array<Record<string, unknown>> = [];
    let receive!: (message: unknown) => Promise<void>;
    panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => { posted.push(m as Record<string, unknown>); return Promise.resolve(true); }, onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);

    panel.setText("Fix the login bug");
    await receive({ type: "enhance" });
    const deepView = posted.filter((m) => m.type === "deepView").at(-1);
    const error = (deepView?.view as { error?: { message?: string; action?: string; actionLabel?: string } })?.error;
    assert.equal(error?.action, "set-cli-path");
    assert.equal(error?.actionLabel, "Set CLI path");
    assert.equal(error?.message, "The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");

    const terminalsBefore = preflightTerminals().length;
    await receive({ type: "send" });
    const failed = posted.filter((m) => m.type === "sendFailed").at(-1);
    assert.equal(failed?.message, "The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
    assert.equal(failed?.action, "set-cli-path");
    assert.equal(preflightTerminals().length, terminalsBefore, "no terminal may spawn for a missing CLI");

    await config.update("provider", "codex", vscode.ConfigurationTarget.Global);
    await receive({ type: "send" });
    const codexFailed = posted.filter((m) => m.type === "sendFailed").at(-1);
    assert.equal(codexFailed?.message, "The Codex CLI was not found. Set promptPreflight.codexPath in settings to the full path of the codex executable.");
    assert.equal(preflightTerminals().length, terminalsBefore, "no terminal may spawn for a missing Codex CLI");

    const cli = await createFakeCli();
    await config.update("provider", "claude", vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await receive({ type: "send" });
    assert.equal(preflightTerminals().length, terminalsBefore + 1, "a present CLI spawns the terminal");
    preflightTerminals().at(-1)?.dispose();
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("codexPath", before.codexPath, vscode.ConfigurationTarget.Global);
    await config.update("provider", before.provider, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("E16: a task survives a send, and a reload lands on a placeholder (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = {
    claudePath: config.get<string>("claudePath", "claude"),
    sendTo: config.get<string>("sendTo", "terminal"),
    gateSending: config.get<boolean>("gateSending", false),
  };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-task-"));
  const storage = vscode.Uri.file(dir);
  const log = new StudyLog(storage);
  const cli = await createFakeCli();
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const build = () => {
      const service = new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl")));
      const panel = new PromptPanel(storage, { root: workspaceRoot(), context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex,
        log, new JsonlRepository(path.join(dir, "sends.jsonl")), NOOP_DEBUG_TRACE, new AgentUsageRecovery({ storagePath: dir, log }),
        { reviews: new JsonlRepository(path.join(dir, "reviews.jsonl")), questions: new JsonlRepository(path.join(dir, "questions.jsonl")), consent: () => null },
        service, e2eQuickEngine());
      const posted: Array<Record<string, unknown>> = [];
      let receive!: (message: unknown) => Promise<void>;
      panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => { posted.push(m as Record<string, unknown>); return Promise.resolve(true); }, onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
      return { receive, posted, panel };
    };
    const draft = "Fix the login bug in src/auth.ts";
    const lines = async (file: string): Promise<Array<Record<string, unknown>>> => {
      try {
        return (await fs.readFile(path.join(dir, file), "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
      } catch { return []; }
    };

    const { receive, posted, panel } = build();
    // The placeholder initializes the task when the draft reaches 15 characters.
    panel.setText(draft);
    await sleep(200);
    const taskEvents = await lines("tasks.jsonl");
    assert.equal(taskEvents.filter((e: Record<string, unknown>) => e.kind === "started").length, 1);
    assert.equal(taskEvents[0].title, "Fix the login…");
    const taskDraftId = taskEvents[0].draftId;
    // A deep review through the fake CLI, then one recorded answer, then a send.
    await receive({ type: "enhance" });
    const deep = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    assert.ok(deep?.view?.openQuestions?.length === 1, "the fake CLI asks one question");
    await receive({ type: "answers", draftId: deep.draftId, answers: [{ id: deep.view.openQuestions[0].id, text: "Redirect", option: 0 }] });
    await receive({ type: "send" });
    // Terminal quantities, read back from the stores (spec: one task, one answer, one send).
    const questionEvents = await lines("questions.jsonl");
    assert.equal(questionEvents.length, 2, "one question event and one answer event");
    assert.equal(questionEvents[0].draftId, taskDraftId);
    assert.equal(questionEvents[1].draftId, taskDraftId);
    const sendEvents = await lines("sends.jsonl");
    assert.equal(sendEvents.length, 1);
    assert.equal(sendEvents[0].text, draft);
    assert.equal(sendEvents[0].draftId, taskDraftId);
    const foldedTask = await lines("tasks.jsonl");
    assert.ok(foldedTask.some(e => e.kind === "draft-updated" && e.text === draft), "the task holds the exact sent draft");
    // A reload lands on a placeholder: no draft, no review, no title.
    posted.length = 0;
    const second = build();
    await second.receive({ type: "ready", version: PROTOCOL_VERSION });
    assert.equal(second.posted.some(m => m.type === "setText"), false);
    assert.equal(second.posted.some(m => m.type === "deepView"), false);
    assert.equal(second.posted.some(m => m.type === "taskTitle"), false);
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

/** Builds a panel host over a task-shaped storage directory, like the panel tests do. */
function buildTaskPanel(dir: string, log: StudyLog): { panel: PromptPanel; posted: Array<Record<string, unknown>>; receive: (message: unknown) => Promise<void> } {
  const questions = new JsonlRepository<Question>(path.join(dir, "questions.jsonl"));
  const reviews = new JsonlRepository<DeepReviewRecord>(path.join(dir, "reviews.jsonl"));
  const service = new TaskService(new JsonlRepository(path.join(dir, "tasks.jsonl")), { deleteStores: { questions, reviews, sends: new JsonlRepository(path.join(dir, "sends.jsonl")) } });
  const panel = new PromptPanel(vscode.Uri.file(dir), { root: workspaceRoot(), context: () => ({}), notes: () => "", paths: () => [] } as unknown as WorkspaceIndex,
    log, new JsonlRepository(path.join(dir, "sends.jsonl")), NOOP_DEBUG_TRACE, new AgentUsageRecovery({ storagePath: dir, log }),
    { reviews, questions, consent: () => null },
    service, e2eQuickEngine());
  const posted: Array<Record<string, unknown>> = [];
  let receive!: (message: unknown) => Promise<void>;
  panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => { posted.push(m as Record<string, unknown>); return Promise.resolve(true); }, onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
  return { panel, posted, receive };
}

test("E17: the catalog lists tasks newest first and resume restores the chosen one (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-catalog-"));
  const cli = await createFakeCli();
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const { panel, posted, receive } = buildTaskPanel(dir, log);
    panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await receive({ type: "enhance" });
    const deepA = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    assert.ok(deepA?.view?.openQuestions?.length === 1);
    await receive({ type: "answers", draftId: deepA.draftId, answers: [{ id: deepA.view.openQuestions[0].id, text: "Redirect", option: 0 }] });
    await receive({ type: "improve" });
    assert.ok(posted.some(m => m.type === "improved"), "the rewrite was produced and recorded");
    // Leave A behind: a new task with its own draft.
    await receive({ type: "newTask" });
    panel.setText("Add greet to src/greet.ts please");
    await sleep(250);
    const catalog = posted.filter(m => m.type === "taskCatalog").at(-1) as { tasks: Array<{ taskId: string; title: string; updatedAt: number }>; current: string | null };
    assert.equal(catalog.tasks.length, 2);
    assert.equal(catalog.tasks[0].title, "Add greet to…");
    // Resume A: its draft, review, Q&A and rewrite return, and it becomes the working task.
    posted.length = 0;
    await receive({ type: "openTask", taskId: catalog.tasks[1].taskId });
    const setText = posted.filter(m => m.type === "setText").at(-1) as { text: string };
    assert.equal(setText.text, "Fix the login bug in src/auth.ts");
    const view = posted.filter(m => m.type === "deepView").at(-1) as { view: { state: string; qaHistory: Array<{ question: string; answer: string; skipped: boolean }> } };
    assert.equal(view.view.state, "ready");
    assert.deepEqual(view.view.qaHistory, [{ id: deepA.view.openQuestions[0].id, question: "What should happen?", answer: "Redirect", skipped: false }]);
    const improved = posted.find(m => m.type === "improved") as { improved: string };
    assert.equal(improved.improved, "Context: The login flow signs the user in.\nChange: Fix the login bug.\nSuccess criterions: A test reproduces the breakage and passes after the fix.");
    assert.equal((posted.filter(m => m.type === "taskCatalog").at(-1) as { current: string | null }).current, catalog.tasks[1].taskId);
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E18: a new task inherits no answers (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-inherit-"));
  const stdinLog = path.join(dir, "stdin.log");
  const cli = path.join(dir, "fake-claude");
  await fs.writeFile(cli, `#!/usr/bin/env node
let input = ""; process.stdin.on("data", d => input += d); process.stdin.on("end", () => {
  require("node:fs").appendFileSync(${JSON.stringify(stdinLog)}, input + "\\n---\\n");
  const result = process.argv.join(" ").includes("improvedPrompt") ? { improvedPrompt: "Add greet to [target]" }
    : { issues: [], questions: [{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error"] }], assumptions: [], contextGaps: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`);
  await fs.chmod(cli, 0o755);
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const { panel, posted, receive } = buildTaskPanel(dir, log);
    panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await receive({ type: "enhance" });
    const deepA = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    assert.ok(deepA?.view?.openQuestions?.length === 1);
    await receive({ type: "answers", draftId: deepA.draftId, answers: [{ id: deepA.view.openQuestions[0].id, text: "Redirect home" }] });
    // The next review of task A consumes the answer.
    await receive({ type: "deepReview" });
    // New task: the placeholder, then task B with a fresh draft id.
    await receive({ type: "newTask" });
    panel.setText("Add greet to src/greet.ts please");
    await sleep(250);
    await receive({ type: "enhance" });
    const requests = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(requests.length, 3, "two deep requests for task A and one for task B");
    assert.ok(!requests[0].includes("<qa>"), "task A's first request has no Q&A yet");
    assert.ok(requests[1].includes("Redirect home"), "task A's second request consumes its answer");
    assert.ok(!requests[2].includes("Redirect home"), "task B's request carries no answer from task A");
    assert.ok(!requests[2].includes("<qa>"), "task B's request has no Q&A section");
    // Task B's questions are its own.
    const questions = (await fs.readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const drafts = new Set(questions.map(q => q.draftId as string));
    assert.equal(drafts.size, 2, "one draft id per task");
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("E19: after a reload the catalog restores the chosen task's draft and Q&A (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-restore-"));
  const cli = await createFakeCli();
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const draft = "Fix the login bug in src/auth.ts";
    const first = buildTaskPanel(dir, log);
    first.panel.setText(draft);
    await sleep(100);
    await first.receive({ type: "enhance" });
    const deepA = first.posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    assert.ok(deepA?.view?.openQuestions?.length === 1);
    await first.receive({ type: "answers", draftId: deepA.draftId, answers: [{ id: deepA.view.openQuestions[0].id, text: "Redirect", option: 0 }] });
    await first.receive({ type: "improve" });
    await first.panel.setText(draft); // settle the debounced draft save
    await sleep(400);
    // A reload lands on a placeholder; the catalog lists the task.
    const second = buildTaskPanel(dir, log);
    await second.receive({ type: "ready", version: PROTOCOL_VERSION });
    assert.equal(second.posted.some(m => m.type === "setText"), false, "no draft auto-restores");
    assert.equal(second.posted.some(m => m.type === "deepView"), false, "no review auto-restores");
    const catalog = second.posted.filter(m => m.type === "taskCatalog").at(-1) as { tasks: Array<{ taskId: string; title: string }>; current: string | null };
    assert.equal(catalog.tasks.length, 1);
    assert.equal(catalog.tasks[0].title, "Fix the login…");
    assert.equal(catalog.current, null);
    // Resuming brings the draft, Q&A and rewrite back and the send attributes to the same draft.
    second.posted.length = 0;
    await second.receive({ type: "openTask", taskId: catalog.tasks[0].taskId });
    const setText = second.posted.filter(m => m.type === "setText").at(-1) as { text: string };
    assert.equal(setText.text, draft);
    const view = second.posted.filter(m => m.type === "deepView").at(-1) as { view: { state: string; qaHistory: Array<{ question: string; answer: string; skipped: boolean }> } };
    assert.equal(view.view.state, "ready");
    assert.deepEqual(view.view.qaHistory, [{ id: deepA.view.openQuestions[0].id, question: "What should happen?", answer: "Redirect", skipped: false }]);
    const improved = second.posted.find(m => m.type === "improved") as { improved: string };
    assert.equal(improved.improved, "Context: The login flow signs the user in.\nChange: Fix the login bug.\nSuccess criterions: A test reproduces the breakage and passes after the fix.");
    await second.receive({ type: "send" });
    const sends = (await fs.readFile(path.join(dir, "sends.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(sends.length, 1);
    assert.equal(sends[0].draftId, deepA.draftId);
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E20: deleting a task removes it and everything it holds (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-delete-"));
  const cli = await createFakeCli();
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const lines = async (file: string): Promise<Array<Record<string, unknown>>> => {
      try {
        return (await fs.readFile(path.join(dir, file), "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
      } catch { return []; }
    };
    // Task A: a draft, a review, an answer and a send. Task B: only a draft.
    const first = buildTaskPanel(dir, log);
    first.panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await first.receive({ type: "enhance" });
    const deepA = first.posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    await first.receive({ type: "answers", draftId: deepA.draftId, answers: [{ id: deepA.view.openQuestions[0].id, text: "Redirect", option: 0 }] });
    await first.receive({ type: "send" });
    await first.receive({ type: "newTask" });
    first.panel.setText("Add greet to src/greet.ts please");
    await sleep(250);
    assert.equal((await lines("tasks.jsonl")).filter(e => e.kind === "started").length, 2);
    assert.equal((await lines("questions.jsonl")).length, 2, "one question and one answer for task A");
    assert.equal((await lines("sends.jsonl")).length, 1);
    // Deleting the working task A: the cross on the catalog row.
    const otherId = (await lines("tasks.jsonl")).filter(e => e.kind === "started")[0].id as string;
    assert.notEqual(otherId, undefined);
    first.posted.length = 0;
    await first.receive({ type: "deleteTask", taskId: otherId });
    assert.equal((await lines("tasks.jsonl")).filter(e => e.kind === "started").length, 1, "only task B remains");
    assert.equal((await lines("questions.jsonl")).length, 0, "task A's question and answer are gone");
    assert.equal((await lines("reviews.jsonl")).length, 0, "task A's review is gone");
    assert.equal((await lines("sends.jsonl")).length, 0, "task A's send record is gone");
    const switched = first.posted.some(m => m.type === "taskSwitched");
    assert.equal(switched, false, "deleting task B leaves the working task alone");
    // Deleting the working task lands on a placeholder.
    const workingId = (await lines("tasks.jsonl")).filter(e => e.kind === "started")[0].id as string;
    await first.receive({ type: "deleteTask", taskId: workingId });
    assert.equal(first.posted.some(m => m.type === "taskSwitched"), true);
    assert.equal((first.posted.filter(m => m.type === "taskCatalog").at(-1) as { tasks: unknown[] }).tasks.length, 0);
    // A second click changes nothing.
    first.posted.length = 0;
    await first.receive({ type: "deleteTask", taskId: workingId });
    assert.equal(first.posted.some(m => m.type === "taskSwitched"), false);
    // The study log was never created and the stores hold nothing.
    const storage = await fs.readdir(dir);
    assert.ok(!storage.includes("study-events-v2.jsonl"), "the study log is untouched by a task delete");
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E21: renaming a task updates its catalog key in place, without reordering (#92)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-rename-"));
  const cli = await createFakeCli();
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const lines = async (file: string): Promise<Array<Record<string, unknown>>> =>
      (await fs.readFile(path.join(dir, file), "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
    const { panel, posted, receive } = buildTaskPanel(dir, log);
    // Two tasks: A (older) and B (newer). The rename must not reorder them.
    panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await receive({ type: "newTask" });
    panel.setText("Add greet to src/greet.ts please");
    await sleep(250);
    const started = (await lines("tasks.jsonl")).filter(e => e.kind === "started");
    assert.equal(started.length, 2);
    const aId = started[0].id as string;
    const aUuid = started[0].id;
    posted.length = 0;
    await receive({ type: "renameTask", taskId: aId, title: "Auth login redesign" });
    // Terminal quantities, read back from the store.
    const events = await lines("tasks.jsonl");
    const renameEvents = events.filter(e => e.kind === "renamed");
    assert.equal(renameEvents.length, 1);
    assert.equal(renameEvents[0].id, aUuid, "the persisted task key is immutable");
    assert.equal(renameEvents[0].title, "Auth login redesign");
    assert.equal((events.find(e => e.kind === "started") as { title: string }).title, "Fix the login…", "the history keeps the generated key");
    const catalog = posted.filter(m => m.type === "taskCatalog").at(-1) as { tasks: Array<{ taskId: string; title: string }>; current: string | null };
    assert.deepEqual(catalog.tasks.map(t => t.title), ["Add greet to…", "Auth login redesign"], "the renamed task keeps its place");
    // Renaming the working task refreshes its label.
    const workingId = started[1].id as string;
    await receive({ type: "renameTask", taskId: workingId, title: "Greeting work" });
    const label = posted.filter(m => m.type === "taskTitle").at(-1) as { title: string };
    assert.equal(label.title, "Greeting work");
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E22: an amended answer reaches the next review with the amendment note, and runs no model call on its own (#98)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-amend-"));
  const stdinLog = path.join(dir, "stdin.log");
  const cli = path.join(dir, "fake-claude");
  await fs.writeFile(cli, `#!/usr/bin/env node
let input = ""; process.stdin.on("data", d => input += d); process.stdin.on("end", () => {
  require("node:fs").appendFileSync(${JSON.stringify(stdinLog)}, input + "\\n---\\n");
  const result = process.argv.join(" ").includes("improvedPrompt") ? { improvedPrompt: "Add greet to [target]" }
    : { issues: [], questions: [{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error"] }], assumptions: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`);
  await fs.chmod(cli, 0o755);
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const { panel, posted, receive } = buildTaskPanel(dir, log);
    panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await receive({ type: "enhance" });
    const deepA = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    assert.ok(deepA?.view?.openQuestions?.length === 1);
    const id = deepA.view.openQuestions[0].id;
    await receive({ type: "answers", draftId: deepA.draftId, answers: [{ id, text: "Redirect", option: 0 }] });
    // The amend controls ride on the history; the options come from the store when the question is opened.
    await receive({ type: "amendOptions", draftId: deepA.draftId, questionId: id });
    const card = posted.filter(m => m.type === "amendCard").at(-1) as { questionId: string; options: string[]; answer: { text: string; option: number } };
    assert.deepEqual(card, { ...card, questionId: id, options: ["Redirect", "Error"], answer: { text: "Redirect", option: 0 } });
    // The amendment itself calls no model; the next review consumes the amended answer with the note.
    await receive({ type: "amendAnswer", draftId: deepA.draftId, questionId: id, text: "Redirect home", option: 1 });
    const calls = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(calls.length, 1, "the amend ran no model call");
    const view = posted.filter(m => m.type === "deepView").at(-1) as { view: { qaHistory: Array<{ id: string; question: string; answer: string; skipped: boolean }> } };
    assert.deepEqual(view.view.qaHistory, [{ id, question: "What should happen?", answer: "Redirect home", skipped: false }]);
    const amend = JSON.parse((await fs.readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1) ?? "{}");
    assert.equal(amend.id, id);
    assert.deepEqual(amend.answer, { text: "Redirect home", option: 1, answeredAt: amend.ts });
    assert.equal(amend.amendedAt, amend.ts);
    await receive({ type: "improve" });
    const after = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(after.length, 2, "the rewrite ran only on request");
    assert.ok(after[1].includes("Redirect home"), "the rewrite consumes the amended answer");
    assert.ok(after[1].includes(AMENDMENT_NOTE), "the rewrite carries the amendment note");
    // A skipped question can gain a real answer the same way.
    await receive({ type: "deepReview" });
    const next = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    const newId = next.view.openQuestions[0].id;
    await receive({ type: "answers", draftId: next.draftId, answers: [{ id: newId, skip: true }] });
    await receive({ type: "amendAnswer", draftId: next.draftId, questionId: newId, text: "Show an error page" });
    const last = JSON.parse((await fs.readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1) ?? "{}");
    assert.equal(last.id, newId);
    assert.equal(last.answer.text, "Show an error page");
    assert.equal(last.amendedAt, last.ts);
    const calls2 = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(calls2.length, 3, "the amend of the skip ran no model call");
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("E23: a deleted answer leaves the Q&A context, and the next review may re-ask it (#98)", async () => {
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const before = { claudePath: config.get<string>("claudePath", "claude"), sendTo: config.get<string>("sendTo", "terminal"), gateSending: config.get<boolean>("gateSending", false) };
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-delete-answer-"));
  const stdinLog = path.join(dir, "stdin.log");
  const cli = path.join(dir, "fake-claude");
  await fs.writeFile(cli, `#!/usr/bin/env node
let input = ""; process.stdin.on("data", d => input += d); process.stdin.on("end", () => {
  require("node:fs").appendFileSync(${JSON.stringify(stdinLog)}, input + "\\n---\\n");
  const result = { issues: [], questions: [{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error"] }], assumptions: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`);
  await fs.chmod(cli, 0o755);
  try {
    await config.update("sendTo", "clipboard", vscode.ConfigurationTarget.Global);
    await config.update("gateSending", false, vscode.ConfigurationTarget.Global);
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    await sleep(300);
    const log = new StudyLog(vscode.Uri.file(dir));
    const { panel, posted, receive } = buildTaskPanel(dir, log);
    panel.setText("Fix the login bug in src/auth.ts");
    await sleep(250);
    await receive({ type: "enhance" });
    const deepA = posted.filter(m => m.type === "deepView").at(-1) as { draftId: string; view: { openQuestions: Array<{ id: string }> } };
    const id = deepA.view.openQuestions[0].id;
    await receive({ type: "answers", draftId: deepA.draftId, answers: [{ id, text: "Redirect", option: 0 }] });
    // The next review consumes the answer first, so the delete has a recorded decision to remove.
    await receive({ type: "deepReview" });
    let calls = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(calls.length, 2);
    assert.ok(calls[1].includes("Q: What should happen?\nA: Redirect"), "the second request saw the answer");
    // Round 2 asked its own copy of the question; the recorded round-1 answer stays in the history.
    const round2 = posted.filter(m => m.type === "deepView").at(-1) as { view: { openQuestions: Array<{ id: string }>; qaHistory: Array<{ id: string; answer: string }> } };
    const round2Id = round2.view.openQuestions[0].id;
    assert.notEqual(round2Id, id);
    assert.deepEqual(round2.view.qaHistory, [{ id, question: "What should happen?", answer: "Redirect", skipped: false }]);
    // Deleting the answer removes the decision: the question is open again and leaves the context.
    await receive({ type: "deleteAnswer", draftId: deepA.draftId, questionId: id });
    const view = posted.filter(m => m.type === "deepView").at(-1) as { view: { qaHistory: unknown[]; openQuestions: Array<{ id: string }> } };
    assert.deepEqual(view.view.qaHistory, []);
    assert.deepEqual(view.view.openQuestions.map(q => q.id), [round2Id]);
    const deleted = JSON.parse((await fs.readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1) ?? "{}");
    assert.equal(deleted.id, id);
    assert.equal(deleted.deletedAt, deleted.ts);
    assert.equal(deleted.answer, undefined);
    // Nothing runs on its own; the next review re-asks the question without the old answer.
    await receive({ type: "deepReview" });
    calls = (await fs.readFile(stdinLog, "utf8")).split("\n---\n").filter(Boolean);
    assert.equal(calls.length, 3, "the delete ran no model call");
    assert.ok(!calls[2].includes("Redirect"), "the next request does not see the deleted answer");
    const next = posted.filter(m => m.type === "deepView").at(-1) as { view: { openQuestions: Array<{ id: string }> } };
    assert.equal(next.view.openQuestions.length, 1, "the shown review asks its own question again");
    assert.ok(!next.view.openQuestions.some(q => q.id === id), "the deleted answer's question belongs to the earlier round");
  } finally {
    await config.update("claudePath", before.claudePath, vscode.ConfigurationTarget.Global);
    await config.update("sendTo", before.sendTo, vscode.ConfigurationTarget.Global);
    await config.update("gateSending", before.gateSending, vscode.ConfigurationTarget.Global);
    await sleep(200);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(path.dirname(cli), { recursive: true, force: true });
  }
});

test("Claude follow-up uses the same real VS Code terminal process and session", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-e2e-reuse-"));
  const config = vscode.workspace.getConfiguration("promptPreflight");
  const old = config.inspect("claudePath")?.globalValue;
  const capture = path.join(dir, "conversation.json");
  const cli = path.join(dir, "conversation-cli");
  const initialTerminals = new Set(vscode.window.terminals);
  try {
    await fs.writeFile(cli, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const state = { pid: process.pid, sessionId: args[args.indexOf("--session-id") + 1], prompts: [args.at(-1)] };
const save = () => fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify(state));
let input = "";
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.on("data", chunk => {
  input += chunk.toString();
  const start = input.indexOf("\\x1b[200~");
  const end = input.indexOf("\\x1b[201~");
  if (start >= 0 && end > start) {
    // VS Code converts LF to CR on terminal input; bracketed paste treats it as a newline.
    state.prompts.push(input.slice(start + 6, end).replace(/\\r/g, "\\n"));
    input = input.slice(end + 6); save();
  }
});
process.stdin.resume(); save();
`, { mode: 0o755 });
    await config.update("claudePath", cli, vscode.ConfigurationTarget.Global);
    const read = async () => { try { return JSON.parse(await fs.readFile(capture, "utf8")); } catch { return null; } };
    const waitFor = async (predicate: (row: any) => boolean) => {
      for (let i = 0; i < 100; i++) { const row = await read(); if (row && predicate(row)) return row; await sleep(100); }
      throw new Error("Terminal did not receive the expected conversation turn");
    };
    const first = prepareClaudeSession(dir, "real-terminal-task");
    await sendPrompt("Remember the first task", dir, "terminal", "claude", first.sessionId, undefined, first);
    const started = await waitFor(row => row.prompts.length === 1);
    const followup = prepareClaudeSession(dir, "real-terminal-task");
    assert.equal(followup.sessionId, first.sessionId);
    const text = "Keep the same context\nDon't execute $(commands)";
    await sendPrompt(text, dir, "terminal", "claude", followup.sessionId, undefined, followup);
    const continued = await waitFor(row => row.prompts.length === 2);
    assert.equal(continued.pid, started.pid);
    assert.deepEqual(continued.prompts, ["Remember the first task", text]);
    assert.equal(vscode.window.terminals.filter(t => !initialTerminals.has(t)).length, 1);
    assert.notEqual(prepareClaudeSession(dir, "another-task").sessionId, first.sessionId);
    const terminal = followup.terminal!;
    const closed = new Promise<void>(resolve => {
      const listener = vscode.window.onDidCloseTerminal(t => { if (t === terminal) { listener.dispose(); resolve(); } });
    });
    terminal.dispose(); await closed;
    const next = prepareClaudeSession(dir, "real-terminal-task");
    assert.notEqual(next.sessionId, first.sessionId);
  } finally {
    for (const terminal of vscode.window.terminals) if (!initialTerminals.has(terminal)) terminal.dispose();
    await config.update("claudePath", old, vscode.ConfigurationTarget.Global);
    await fs.rm(dir, { recursive: true, force: true });
  }
});

export async function run(): Promise<void> {
  const failures: Array<{ name: string; error: unknown }> = [];
  for (const item of tests) {
    try {
      await item.run();
      console.log(`ok - ${item.name}`);
    } catch (error) {
      failures.push({ name: item.name, error });
      console.error(`not ok - ${item.name}`);
      console.error(error);
    }
  }
  if (failures.length > 0) {
    throw new Error(`${failures.length} e2e test(s) failed: ${failures.map((failure) => failure.name).join(", ")}`);
  }
  console.log(`${tests.length} e2e tests passed`);
}
