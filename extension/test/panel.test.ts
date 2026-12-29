import { mkdtemp, writeFile, chmod, rm, readFile, mkdir } from "node:fs/promises";
import * as assert from "node:assert/strict";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { ACTION_LABELS, hashManifest, hashPrompt, RUBRIC_VERSION, TaskService, type DeepReviewRecord, type Question, type SendRecord } from "@prompt-preflight/core";
import { JsonlRepository } from "../src/repository";
import { NOOP_DEBUG_TRACE, NOOP_REVIEW_TRACE } from "../src/debug/types";
import { AgentUsageRecovery } from "../src/agentUsageRecovery";
import { PromptPanel, QUICK_REVIEW_DELAY_MS, type QuickReviewEngine } from "../src/panel";
import type { LearnedQuickMap } from "../src/learned/types";
import { PROTOCOL_VERSION } from "../src/protocol";
import type { TaskEventPayload } from "@prompt-preflight/core";
import type { WorkspaceIndex } from "../src/workspace";
import { StudyLog } from "../src/studyLog";
import type * as vscode from "vscode";

const platform = vi.hoisted(() => {
  const settings: Record<string, unknown> = {};
  const uri = (fsPath: string) => ({ fsPath, scheme: "file", toString: () => `file://${fsPath}` });
  const workspaceFolders = [] as Array<{ uri: { fsPath: string; toString: () => string } }>;
  return { settings, Uri: { file: uri, joinPath: (base: { fsPath: string }, ...parts: string[]) => uri([base.fsPath, ...parts].join("/")), parse: (value: string) => ({ fsPath: decodeURIComponent(value.replace(/^file:\/\//, "")), scheme: value.startsWith("file:") ? "file" : "", toString: () => value }) },
    RelativePattern: vi.fn((base: unknown, pattern: string) => ({ base, pattern })),
    Position: vi.fn((line: number, character: number) => ({ line, character })),
    SymbolKind: { 12: "Function", Function: 12 },
    languages: { getDiagnostics: vi.fn(() => []) },
    workspace: {
      getConfiguration: () => ({ get: (key: string, fallback: unknown) => settings[key] ?? fallback }),
      workspaceFolders,
      asRelativePath: (target: { fsPath: string }) => target.fsPath.replace(`${workspaceFolders[0]?.uri.fsPath}/`, ""),
      openTextDocument: vi.fn(),
      findFiles: vi.fn(async () => []),
      fs: { stat: async (target: { fsPath: string }) => { await (await import("node:fs/promises")).stat(target.fsPath); return {}; } },
    },
    env: { clipboard: { writeText: vi.fn(async () => {}) }, openExternal: vi.fn() },
    commands: { executeCommand: vi.fn() },
    window: {
      showWarningMessage: vi.fn<() => Promise<string | undefined>>(async () => "Send anyway"),
      showErrorMessage: vi.fn(), showInformationMessage: vi.fn(),
      terminals: [] as any[],
      createTerminal: vi.fn((options: unknown) => {
        const terminal = { creationOptions: options, show: vi.fn(), sendText: vi.fn() };
        platform.window.terminals.push(terminal);
        return terminal;
      }),
      onDidCloseTerminal: vi.fn(() => ({ dispose: vi.fn() })),
    },
  };
});
vi.mock("vscode", () => ({ ...platform, default: platform }));
let dir: string;
let receive: (message: unknown) => Promise<void>;
let panel: PromptPanel;
let messages: any[];
let events: any[];
let sends: JsonlRepository<SendRecord>;
let debug: typeof NOOP_DEBUG_TRACE;
let traces: Array<typeof NOOP_REVIEW_TRACE>;
let consent: { version: number; decision: "accepted" | "declined"; decidedAt: string } | null;
let paths: string[];
let quickImpl: (text: string) => Promise<LearnedQuickMap>;
let quickEngine: QuickReviewEngine;

const emptyLabels = () => ({
  systemContext: [], taskContext: [], functional: [], nonFunctional: [],
  target: [], consequents: [], successCriterions: [],
});

function makeQuickMap(text: string, overrides: Partial<LearnedQuickMap> = {}): LearnedQuickMap {
  return {
    promptHash: hashPrompt(text),
    rubricVersion: RUBRIC_VERSION,
    labeller: "learned-shallow-heads",
    featureMode: "embedding",
    modelHash: "test-model-hash",
    fallbackUsed: false,
    fallbackReason: null,
    parts: [{ id: "p1", text, start: 0, end: text.length, confidence: 1, maxLeafProb: 1, firedCount: 0, topProb: {}, detailProb: {}, firedLeaves: [] }],
    labels: emptyLabels(),
    evidence: [],
    leafCounts: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
    details: { systemContext: 20, taskContext: 0, functional: 15, nonFunctional: 0, target: 15, consequents: 5, context: 20 },
    proofKinds: [],
    tops: { context: 20, changeReq: 20, successCriterions: 20 },
    score: 100,
    level: "clear",
    assessedBuckets: ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents", "successCriterions"],
    missing: [],
    modelConfidence: 1,
    signals: { leafEvidenceCount: 0, bySignal: {} },
    modelId: "Xenova/all-MiniLM-L6-v2",
    modelDtype: "q8",
    leafEvidence: [],
    provider: { usage: null, latencyMs: 5 },
    ...overrides,
  } as LearnedQuickMap;
}
/** A fake CLI that logs each stdin payload and asks one question with two options. */
const loggingCli = (log: string) => `#!/usr/bin/env node
let input = ""; process.stdin.on("data", d => input += d); process.stdin.on("end", () => {
  require("node:fs").appendFileSync(${JSON.stringify(log)}, input + "\\n---\\n");
  const result = process.argv.join(" ").includes("improvedPrompt") ? { improvedPrompt: "Add greet to [target]" }
    : { issues: [], questions: [{ question: "Which target?", why: "Locate the change", options: ["src/a.ts", "src/b.ts"] }], assumptions: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`;
let tasks: JsonlRepository<TaskEventPayload>;
let usageRecovery: AgentUsageRecovery;
let log: StudyLog;
const view = () => ({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => messages.push(m), onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
/** A new host over the same storage, as after a window reload. */
function reloadPanel(): PromptPanel {
  const questions = new JsonlRepository<Question>(path.join(dir, "questions.jsonl"));
  const reviews = new JsonlRepository<DeepReviewRecord>(path.join(dir, "reviews.jsonl"));
  const next = new PromptPanel(platform.Uri.file(dir) as vscode.Uri, { root: dir, context: () => ({}), notes: () => "", paths: () => paths } as unknown as WorkspaceIndex, log, sends, debug, usageRecovery,
    { reviews, questions, consent: () => consent },
    new TaskService(tasks, { deleteStores: { questions, reviews, sends } }), quickEngine);
  next.resolveWebviewView(view());
  return next;
}
type TestPanel = { runReview(mode: "quick" | "deep"): Promise<unknown>; captureAgentUsage(links: { draftId: string; sendId: string; sessionId: string }): Promise<void> };
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "preflight-panel-"));
  platform.settings.gateSending = false;
  platform.settings.sendTo = "clipboard";
  platform.settings.quickReviewOnPause = true; // Even a legacy opt-in must not start inference.
  platform.workspace.workspaceFolders.length = 0;
  platform.languages.getDiagnostics.mockClear();
  platform.languages.getDiagnostics.mockImplementation(() => []);
  platform.workspace.openTextDocument.mockReset();
  platform.env.clipboard.writeText.mockClear(); platform.window.showWarningMessage.mockClear();
  platform.window.terminals.length = 0;
  platform.window.createTerminal.mockClear(); platform.window.showErrorMessage.mockClear();
  const cli = path.join(dir, "fake-claude");
  await writeFile(cli, '#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({result:JSON.stringify(process.argv.join(" ").includes("improvedPrompt")?{improvedPrompt:"Add greet to [target]"}:process.argv.join(" ").includes("no prose")?{issues:[],questions:[{question:"Which target?",why:"Locate the change",options:[]}],assumptions:[],ready:false}:{dimensions:{context:20,changeReq:20,successCriterions:20},detail:{systemContext:20,taskContext:0,functional:15,nonFunctional:0,target:15,consequents:5},attributes:{systemContext:["Affected area","Source of truth","Workflow position","Term definition"],taskContext:[],functional:["Capability","Input-output contract"],nonFunctional:[],target:["Surface","What changes there"],consequents:["Work order"],successCriterions:["Named test or check","Outcome statement"]},issues:[],questions:[]}),usage:{input_tokens:12,output_tokens:7},total_cost_usd:0.002})));\n');
  await chmod(cli, 0o755);
  platform.settings.claudePath = cli;
  events = []; messages = [];
  consent = null;
  paths = [];
  log = { enabled: true, participant: "", getEvents: async () => events, writeOnce: async (event: string, links: unknown, data: unknown, id: string) => { if (!events.some(e => e.id === id)) events.push({ event, ...links as object, ...data as object, id }); return true; }, write: async (event: string, links: unknown, data: unknown) => { events.push({ event, ...links as object, ...data as object }); } } as unknown as StudyLog;
  sends = new JsonlRepository(path.join(dir, "sends.jsonl"));
  quickImpl = async (text) => makeQuickMap(text);
  quickEngine = { analyzeDraft: vi.fn((text: string) => quickImpl(text)) };
  traces = [];
  debug = { ...NOOP_DEBUG_TRACE, event: vi.fn(), quickEvaluation: vi.fn(), startReview: vi.fn(() => {
    const trace = { ...NOOP_REVIEW_TRACE, llm: vi.fn(NOOP_REVIEW_TRACE.llm), parsed: vi.fn(), end: vi.fn(), error: vi.fn(), health: vi.fn() };
    traces.push(trace);
    return trace;
  }) };
  tasks = new JsonlRepository(path.join(dir, "tasks.jsonl"));
  usageRecovery = new AgentUsageRecovery({ storagePath: dir, log, homeDir: path.join(dir, "home") });
  panel = reloadPanel();
});
afterEach(async () => {
  panel.dispose();
  await (panel as unknown as { tasks: TaskService }).tasks.flush();
  await rm(dir, { recursive: true, force: true });
});
it("sends exactly the typed draft without a default modal or rule score", async () => {
  const text = "  Improve it with sk-1234567890abcdefghij [value]\n";
  panel.setText(text);
  await receive({ type: "send" });
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
  expect(platform.env.clipboard.writeText).toHaveBeenCalledWith(text);
  const send = events.find(e => e.event === "send");
  expect(send).toMatchObject({ firstScore: null, finalScore: null, scoreAvailable: false });
  expect(send).not.toHaveProperty("prompt");
  expect(JSON.parse((await readFile(path.join(dir, "sends.jsonl"), "utf8")).trim()).text).toBe(text);
});
it("keeps explicit local quick scores linked to later sends", async () => {
  platform.settings.gateSending = true;
  panel.setText("Add a test in src/login.ts that expects a 200 status");
  await (panel as unknown as TestPanel).runReview("quick");
  await new Promise((resolve) => setImmediate(resolve));
  await receive({ type: "send" });
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
  const send = events.find(e => e.event === "send");
  expect(send).toMatchObject({ firstScore: 100, finalScore: 100, scoreSource: "quick", preflightInputTokens: 0, preflightOutputTokens: 0, agentInputTokens: null });
  for (const event of events) expect(event.sendId).toBe(send.sendId);
  expect(events.map(e => e.event)).toEqual(["score", "review", "send"]);
  expect(messages.some(m => m.type === "score" && m.state === "scored")).toBe(true);
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "delivered" }));
});
it("debounces the local quick review, ignores malformed messages and keeps the previous score while pending", async () => {
  vi.useFakeTimers();
  try {
    await receive(null); await receive({ type: "input", text: 3 }); await receive({ type: "unknown" });
    await receive({ type: "input", text: "Improve it" });
    await vi.advanceTimersByTimeAsync(QUICK_REVIEW_DELAY_MS + 100);
    expect(quickEngine.analyzeDraft).not.toHaveBeenCalled();
    expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "idle", score: null });

    const first = "Improve this prompt now";
    await receive({ type: "input", text: first });
    await vi.advanceTimersByTimeAsync(QUICK_REVIEW_DELAY_MS - 1);
    expect(quickEngine.analyzeDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await Promise.resolve();
    expect(quickEngine.analyzeDraft).toHaveBeenCalledWith(first);
    expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "scored", score: { score: 100 } });

    const smallDelta = "Improve this prompt now with details";
    await receive({ type: "input", text: smallDelta });
    expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({
      state: "stale",
      score: { score: 100 },
    });
    await vi.advanceTimersByTimeAsync(QUICK_REVIEW_DELAY_MS + 100);
    expect(quickEngine.analyzeDraft).toHaveBeenCalledTimes(1);

    const second = "Improve this prompt now with many more details";
    await receive({ type: "input", text: second });
    await vi.advanceTimersByTimeAsync(QUICK_REVIEW_DELAY_MS - 1);
    expect(quickEngine.analyzeDraft).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await Promise.resolve();
    expect(quickEngine.analyzeDraft).toHaveBeenCalledTimes(2);
    expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "scored", score: { score: 100 } });
    expect(Object.keys((panel as unknown as { running: object }).running)).toEqual([]);
  } finally { vi.useRealTimers(); }
});
it("discards a completed quick review after the draft changes", async () => {
  let resolveMap!: (map: LearnedQuickMap) => void;
  quickImpl = (text) => new Promise((resolve) => { resolveMap = (map) => resolve(map ?? makeQuickMap(text)); });
  panel.setText("Add greet to src/a.ts and test the result");
  const pending = (panel as unknown as TestPanel).runReview("quick");
  panel.setText("A different draft");
  resolveMap(makeQuickMap("Add greet to src/a.ts and test the result"));
  await pending;
  expect(events.filter(e => e.event === "score")).toHaveLength(0);
  expect(messages.some(m => m.type === "score" && m.state === "scored")).toBe(false);
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "stale_discarded" }));
});
it("gated Send starts one immediate local quick review and uses its fresh score", async () => {
  platform.settings.gateSending = true;
  const text = "Add a test in src/login.ts that expects a 200 status";
  let resolveMap!: (map: LearnedQuickMap) => void;
  quickImpl = (input) => new Promise((resolve) => { resolveMap = (map) => resolve(map ?? makeQuickMap(input)); });
  panel.setText(text);
  const pending = receive({ type: "send" });
  await vi.waitFor(() => expect(quickEngine.analyzeDraft).toHaveBeenCalledWith(text));
  resolveMap(makeQuickMap(text));
  await pending;
  await new Promise((resolve) => setImmediate(resolve));
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
  expect(events.filter(e => e.event === "send")).toHaveLength(1);
  expect(events.find(e => e.event === "send")).toMatchObject({ firstScore: 100, finalScore: 100, scoreSource: "quick" });
  expect(events.filter(e => e.event === "score")).toHaveLength(1);
});

it("keeps the Claude terminal send with its session id", async () => {
  platform.settings.sendTo = "terminal";
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "send" });
  expect(platform.window.createTerminal).toHaveBeenCalledWith(expect.objectContaining({
    name: "Claude Code (Preflight)",
    shellPath: platform.settings.claudePath,
    shellArgs: ["--session-id", expect.any(String), "--", "Add greet to an appropriate module"],
    env: expect.objectContaining({ PREFLIGHT_AGENT_SESSION_ID: expect.any(String) }),
  }));
  expect(messages.filter(m => m.type === "sent").at(-1)).toMatchObject({ target: "terminal", agent: "Claude Code" });
});
it("fails the terminal send closed for a missing CLI and creates no terminal", async () => {
  platform.settings.sendTo = "terminal";
  platform.settings.claudePath = path.join(dir, "missing-claude");
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "send" });
  expect(platform.window.createTerminal).not.toHaveBeenCalled();
  expect(platform.env.clipboard.writeText).not.toHaveBeenCalled();
  const failed = messages.filter(m => m.type === "sendFailed").at(-1);
  expect(failed).toMatchObject({ action: "set-cli-path", actionLabel: ACTION_LABELS["set-cli-path"] });
  expect(failed.message).toBe("The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
  expect(events.filter(e => e.event === "send")).toHaveLength(0);
});
it("fails the codex terminal send closed for a missing codex CLI", async () => {
  platform.settings.sendTo = "terminal";
  platform.settings.provider = "codex";
  platform.settings.codexPath = path.join(dir, "missing-codex");
  try {
    panel.setText("Add greet to an appropriate module");
    await receive({ type: "send" });
    expect(platform.window.createTerminal).not.toHaveBeenCalled();
    const failed = messages.filter(m => m.type === "sendFailed").at(-1);
    expect(failed.message).toBe("The Codex CLI was not found. Set promptPreflight.codexPath in settings to the full path of the codex executable.");
    expect(events.filter(e => e.event === "send")).toHaveLength(0);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});
it("hands the terminal send to the codex CLI without a session id", async () => {
  const cli = path.join(dir, "fake-codex");
  await writeFile(cli, "#!/usr/bin/env node\nprocess.stdin.resume();\n");
  await chmod(cli, 0o755);
  platform.settings.sendTo = "terminal";
  platform.settings.provider = "codex";
  platform.settings.codexPath = cli;
  try {
    panel.setText("Add greet to an appropriate module");
    await receive({ type: "send" });
    expect(platform.window.createTerminal).toHaveBeenCalledWith(expect.objectContaining({
      name: "Codex (Preflight)", shellPath: cli, shellArgs: ["Add greet to an appropriate module"], env: undefined,
    }));
    expect(messages.filter(m => m.type === "sent").at(-1)).toMatchObject({ target: "terminal", agent: "Codex" });
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});
it("attaches separately accounted transcript usage to the exact send id", async () => {
  panel.setText("Add greet to src/a.ts and test the result");
  await (panel as unknown as TestPanel).runReview("quick");
  await receive({ type: "send" });
  const send = events.find(e => e.event === "send");
  const sessionId = "test-session";
  const project = dir.replace(/[^A-Za-z0-9_-]/g, "-");
  const folder = path.join(dir, "home", ".claude", "projects", project);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, `${sessionId}.jsonl`), JSON.stringify({ type: "assistant", sessionId, cwd: dir, message: { id: "msg-1", role: "assistant", usage: { input_tokens: 20, output_tokens: 9, cache_read_input_tokens: 100, cache_creation_input_tokens: 50 }, content: [] } }) + "\n");
  await (panel as unknown as TestPanel).captureAgentUsage({ draftId: send.draftId, sendId: send.sendId, sessionId });
  expect(events.find(e => e.event === "agent-usage")).toMatchObject({ sendId: send.sendId, sessionId, agentInputTokens: 20, agentOutputTokens: 9, agentCacheReadTokens: 100, agentCacheCreationTokens: 50, agentCostUsd: null, usageAvailable: true });
  expect(send.preflightInputTokens).toBe(0);
});

it("preserves the separate rewrite workflow without a deep score", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const deep = messages.find(m => m.type === "deepView").view;
  expect(deep).not.toHaveProperty("score"); expect(deep).not.toHaveProperty("improvedPrompt");
  expect(deep.openQuestions.map((q: { question: string }) => q.question)).toEqual(["Which target?"]);
  await receive({ type: "improve" });
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  await receive({ type: "useImproved" });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Add greet to [target]");
});
it("confirms on local warnings on a gated send when the local quick review fails", async () => {
  platform.settings.gateSending = true;
  quickImpl = async () => { throw new Error("worker unavailable"); };
  panel.setText("Improve it");
  await receive({ type: "send" });
  expect(platform.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining("local checks"), { modal: true }, "Send anyway");
  expect(events.find(e => e.event === "send").finalScore).toBeNull();
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "error", score: null });
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
});
it("does not send a draft edited while confirmation is open", async () => {
  platform.settings.gateSending = true;
  panel.setText("Improve it");
  const pending = receive({ type: "send" });
  panel.setText("New draft while scoring");
  await pending;
  expect(platform.env.clipboard.writeText).not.toHaveBeenCalled();
  expect(events.some(e => e.event === "send")).toBe(false);
});

it("shows unavailable when the local quick review fails on a fast Send and clears busy state", async () => {
  quickImpl = async () => { throw new Error("worker unavailable"); };
  platform.settings.gateSending = true;
  platform.window.showWarningMessage.mockResolvedValueOnce(undefined);
  panel.setText("Improve it");
  await receive({ type: "send" });
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "error", score: null });
  expect(messages.filter(m => m.type === "sending").at(-1).busy).toBe(false);
  expect(platform.env.clipboard.writeText).not.toHaveBeenCalled();
});

it("cancels the pending session when the draft changes during tracking and tracks the next send", async () => {
  platform.settings.sendTo = "terminal";
  const recovery = (panel as unknown as { usageRecovery: AgentUsageRecovery }).usageRecovery;
  const track = recovery.track.bind(recovery);
  vi.spyOn(recovery, "track").mockImplementationOnce(async (...args) => {
    const tracked = await track(...args);
    panel.setText("A new draft");
    return tracked;
  });
  panel.setText("Original draft");
  await receive({ type: "send" });
  expect(platform.window.createTerminal).not.toHaveBeenCalled();
  await receive({ type: "send" });
  expect(platform.window.createTerminal).toHaveBeenCalledOnce();
  const jobs = (await readFile(path.join(dir, "agent-usage-pending.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  expect(jobs.map(job => job.state)).toEqual(["pending", "cancelled", "pending"]);
  expect(jobs[0].sessionId).not.toBe(jobs[2].sessionId);
});

it("preserves text typed during clipboard handoff and assigns the next send its own ID", async () => {
  platform.env.clipboard.writeText.mockImplementationOnce(async () => { panel.setText("Next draft"); });
  panel.setText("First draft");
  await receive({ type: "send" });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Next draft");
  await receive({ type: "send" });
  const sends = events.filter(e => e.event === "send");
  expect(new Set(sends.map(e => e.sendId)).size).toBe(2);
  expect(platform.env.clipboard.writeText.mock.calls).toEqual([["First draft"], ["Next draft"]]);
});

it("reports malformed rewrites inline and retains the draft and review", async () => {
  panel.setText("Improve it");
  await receive({ type: "deepReview" });
  await writeFile(platform.settings.claudePath as string, '#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({result:"not JSON"})));\n');
  await receive({ type: "improve" });
  expect(messages.filter(m => m.type === "rewriteError").at(-1)).toMatchObject({ text: "Improve it", error: expect.stringContaining("unreadable") });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Improve it");
});
it("resumes legacy migration without importing the same line again", async () => {
  platform.settings["studyLog.enabled"] = true;
  await writeFile(path.join(dir, "study-log.jsonl"), JSON.stringify({ event: "send", ts: "2026-11-18T00:00:00Z", prompt: "old", finalScore: 95 }) + "\n");
  const links = { draftId: "d", sendId: "s", sessionId: null };
  await new StudyLog(platform.Uri.file(dir) as vscode.Uri).write("send", links, {});
  await new StudyLog(platform.Uri.file(dir) as vscode.Uri).write("outcome", links, { outcome: "passed" });
  const rows = (await readFile(path.join(dir, "study-events-v2.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  expect(rows).toHaveLength(3);
  expect(rows.filter(row => row.id === "legacy-1")).toHaveLength(1);
  expect(rows[0]).toMatchObject({ firstScore: null, finalScore: null, legacyRuleScore: 95 });
});

it("Deep review only reviews; Submit only saves; Improve rewrites with every answer, without changing the draft until applied (#15, #89)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  expect(events.filter(e => e.event === "review")).toHaveLength(1);
  expect(messages.some(m => m.type === "improved" || m.type === "rewriting")).toBe(false);
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const [q] = shown.view.openQuestions;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: q.id, text: "src/b.ts", option: 1 }] });
  const calls = async () => (await readFile(log, "utf8")).split("\n---\n").filter(Boolean);
  expect(await calls()).toHaveLength(1);
  expect(messages.some(m => m.type === "improved" || m.type === "rewriting")).toBe(false);
  const after = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(after.openQuestions).toEqual([]);
  expect(after.qaHistory).toEqual([{ id: q.id, question: "Which target?", answer: "src/b.ts", skipped: false }]);
  expect(after.canImprove).toBe(true);
  await receive({ type: "improve" });
  expect((await calls())[1]).toContain("Answers:\n- Which target? src/b.ts");
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Improve the greeting");
  await receive({ type: "useImproved" });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Add greet to [target]");
});

it("serializes concurrent duplicate usage writes and deduplicates them after restart", async () => {
  platform.settings["studyLog.enabled"] = true;
  const storage = platform.Uri.file(dir) as vscode.Uri;
  const links = { draftId: "d", sendId: "s", sessionId: "session" };
  const study = new StudyLog(storage);
  await Promise.all(Array.from({ length: 5 }, () => study.writeOnce("agent-usage", links, { agentInputTokens: 5 }, "stable-usage", "original")));
  await new StudyLog(storage).writeOnce("agent-usage", links, { agentInputTokens: 5 }, "stable-usage", "new-label");
  const rows = await new StudyLog(storage).getEvents();
  expect(rows).toHaveLength(1); expect(rows[0].participant).toBe("original");
});

it("shares send history state across clear and subsequent sends", async () => {
  panel.setText("First send");
  await receive({ type: "send" });
  expect((await sends.list()).events.map(event => event.seq)).toEqual([1]);
  expect(await sends.clear()).toEqual({ deleted: 1 });
  panel.setText("After clear");
  await receive({ type: "send" });
  panel.setText("Next send");
  await receive({ type: "send" });
  const stored = (await sends.list()).events;
  expect(stored.map(event => [event.seq, event.text])).toEqual([[1, "After clear"], [2, "Next send"]]);
  const disk = (await readFile(path.join(dir, "sends.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  expect(disk).toEqual(stored);
});
it("logs quick evaluations off the LLM review trace and traces deep and rewrite calls without health probes", async () => {
  panel.setText("Add greet to an appropriate module");
  await (panel as unknown as TestPanel).runReview("quick");
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "delivered" }));
  expect(debug.startReview).not.toHaveBeenCalled();
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/a.ts" }] });
  expect(debug.startReview).toHaveBeenCalledTimes(1);
  await receive({ type: "improve" });
  expect(debug.startReview).toHaveBeenCalledTimes(2);
  for (const [index, mode] of ["deep", "improve"].entries()) {
    expect(debug.startReview).toHaveBeenNthCalledWith(index + 1, expect.objectContaining({ mode }));
    expect(traces[index].llm).toHaveBeenCalledWith({ mode, generationMethod: "cli", timeoutMs: 120000 });
    expect(traces[index].parsed).toHaveBeenCalledOnce();
    expect(traces[index].end).toHaveBeenCalledWith("ok");
    expect(traces[index].health).not.toHaveBeenCalled();
  }
  expect(debug.event).toHaveBeenCalledWith("ui.input", expect.any(Object), "debug");
  expect(debug.event).toHaveBeenCalledWith("ui.action", { "prompt_preflight.action": "enhance" }, "info");
});

it.skipIf(process.platform === "win32")("runs Enhance and rewriting through the selected Codex provider", async () => {
  const binary = path.join(dir, "fake-codex");
  await writeFile(binary, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.readFileSync(0);
const schema = JSON.parse(fs.readFileSync(args[args.indexOf("--output-schema") + 1], "utf8"));
const response = "improvedPrompt" in schema.properties ? { improvedPrompt: "Add greet to [target]" }
  : { issues: [], questions: [{ question: "Where?", why: "Locate the change", options: [] }], assumptions: [] };
console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: JSON.stringify(response) } }));
console.log(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 5, output_tokens: 3 } }));
`, { mode: 0o755 });
  platform.settings.provider = "codex";
  platform.settings.codexPath = binary;
  try {
    panel.setText("Add a greeting");
    await receive({ type: "enhance" });
    const shown = messages.filter(m => m.type === "deepView").at(-1);
    await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/a.ts" }] });
    await receive({ type: "improve" });
    expect(messages.find(message => message.type === "improved")?.improved).toBe("Add greet to [target]");
    expect(events.filter(event => event.event === "review").map(event => event.provider)).toEqual(["codex", "codex"]);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});

it.each(["claude", "codex"] as const)("names the setting and skips the popup for an absent %s CLI", async (provider) => {
  platform.settings.provider = provider;
  platform.settings[`${provider}Path`] = path.join(dir, "missing-agent");
  platform.env.openExternal.mockClear();
  try {
    panel.setText("Improve the greeting");
    await receive({ type: "enhance" });
    const view = messages.filter(m => m.type === "deepView").at(-1).view;
    expect(view.error?.action).toBe("set-cli-path");
    expect(view.error?.message).toBe(provider === "codex"
      ? "The Codex CLI was not found. Set promptPreflight.codexPath in settings to the full path of the codex executable."
      : "The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
    expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
    expect(platform.env.openExternal).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});

it.skipIf(process.platform === "win32")("maps nonzero Claude subscription output and keeps the draft usable", async () => {
  const script = `#!/usr/bin/env node
process.stdin.resume();
process.stdin.on("end", () => {
  console.log(JSON.stringify({is_error:true, result:"Claude subscription is not active. PRIVATE_DIAGNOSTIC"}));
  process.exitCode = 1;
});
`;
  await writeFile(platform.settings.claudePath as string, script);
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const view = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(view.error?.message).toContain("Sign in to Claude Code");
  expect(JSON.stringify(messages)).not.toContain("PRIVATE_DIAGNOSTIC");
  await receive({ type: "copy" });
  expect(platform.env.clipboard.writeText).toHaveBeenCalledWith("Improve the greeting");
});

it.skipIf(process.platform === "win32")("shows a sanitized Codex usage-limit message for a failed turn", async () => {
  const binary = path.join(dir, "fake-codex-limit");
  await writeFile(binary, `#!/usr/bin/env node
process.stdin.resume();
process.stdin.on("end", () => {
  console.log(JSON.stringify({type:"turn.failed",error:{message:"usage_limit_reached PRIVATE_DIAGNOSTIC"}}));
  process.exitCode = 1;
});
`, { mode: 0o755 });
  platform.settings.provider = "codex";
  platform.settings.codexPath = binary;
  try {
    panel.setText("Improve the greeting");
    await receive({ type: "enhance" });
    const view = messages.filter(m => m.type === "deepView").at(-1).view;
    expect(view.error?.message).toContain("Codex reached a usage or billing limit");
    expect(JSON.stringify(messages)).not.toContain("PRIVATE_DIAGNOSTIC");
    expect(events).toEqual([]);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});
it("gives the rewrite the project instruction files, like the deep review (#125)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  await writeFile(path.join(dir, "AGENTS.md"), "Every change needs a unit test in tests/.\n");
  platform.workspace.workspaceFolders.push({ uri: { fsPath: dir, toString: () => `file://${dir}` } });
  platform.workspace.findFiles.mockResolvedValue([platform.Uri.file(path.join(dir, "AGENTS.md"))] as never);
  consent = { version: 1, decision: "accepted", decidedAt: "2026-12-01T00:00:00.000Z" };
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  await receive({ type: "improve" });
  platform.workspace.findFiles.mockResolvedValue([]);
  const rewrite = (await readFile(log, "utf8")).split("\n---\n").filter(Boolean).at(-1);
  expect(rewrite).toContain("<prompt>");
  expect(rewrite).toContain("Every change needs a unit test in tests/.");
});
it("forwards every ranked learned-tier missing leaf attribute to the deep reviewer prompt", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  const analyzeDraft = vi.fn(async () => ({
    missing: [
      { detail: "functional", leaf: "Capability", targetSentences: ["Fix the login."] },
      { detail: "target", leaf: "Surface", targetSentences: [] },
    ],
  }));
  quickEngine = { analyzeDraft } as unknown as QuickReviewEngine;
  const next = reloadPanel();
  next.setText("Fix the login");
  await receive({ type: "deepReview" });
  const calls = (await readFile(log, "utf8")).split("\n---\n").filter(Boolean);
  expect(analyzeDraft).toHaveBeenCalledWith("Fix the login");
  expect(calls.at(-1)).toContain("<missing-leaf-attributes>");
  expect(calls.at(-1)).toContain("functional / Capability:\n- Fix the login.");
  expect(calls.at(-1)).toContain("target / Surface:\n(no matching draft sentence)");
});

it("shows the deep review as the C5 view and stores the review and its questions (#47)", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const msg = messages.find(m => m.type === "deepView");
  expect(msg).toMatchObject({ text: "Add greet to an appropriate module", usage: { inputTokens: 12, outputTokens: 7 },
    view: { state: "ready", actionable: true, canImprove: true, assumptions: [], qaHistory: [] } });
  expect(msg.view.manifest.rows.map((r: { label: string }) => r.label)).toContain("your draft");
  const lines = async (file: string) => (await readFile(path.join(dir, file), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  const [review] = await lines("reviews.jsonl");
  const questions = await lines("questions.jsonl");
  expect(questions.map(q => [q.question, q.reviewId, q.draftId])).toEqual([["Which target?", review.id, review.draftId]]);
  expect(events.find(e => e.event === "review" && e.mode === "deep").contextManifestHash).toBe(hashManifest(review.contextManifest));
});

it("hides absent sources from the session context of a plain draft (#119)", async () => {
  platform.workspace.workspaceFolders.push({ uri: { fsPath: dir, toString: () => `file://${dir}` } });
  consent = { version: 1, decision: "accepted", decidedAt: "2026-12-01T00:00:00.000Z" };
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const view = messages.filter(m => m.type === "deepView").at(-1).view;
  const rows: Array<{ label: string; reason?: string }> = view.manifest.rows;
  // A plain draft has no agent session, no referenced files, no outline and no
  // diagnostics; none of them says anything, so none of them shows a row (#119).
  expect(rows.some((r) => r.label === "your draft")).toBe(true);
  expect(rows.some((r) => r.reason === "nothing to include")).toBe(false);
  for (const absent of ["the agent session", "the editor problems", "the editor diagnostics", "the code outline"]) {
    expect(rows.some((r) => r.label === absent), absent).toBe(false);
  }
  // Whatever the git state of the folder, the section states its name (#119).
  const git = rows.find((r) => r.label === "the git working directory" || r.label === "the uncommitted changes");
  expect(git?.label).toBe("the git working directory");
});

it("never lists the code outline in the session context (#119)", async () => {
  const src = path.join(dir, "src");
  await mkdir(src, { recursive: true });
  await writeFile(path.join(src, "greet.ts"), "export function greet() { return 1; }\n");
  platform.workspace.workspaceFolders.push({ uri: { fsPath: dir, toString: () => `file://${dir}` } });
  consent = { version: 1, decision: "accepted", decidedAt: "2026-12-01T00:00:00.000Z" };
  platform.workspace.openTextDocument.mockImplementation(async (target: { fsPath: string }) => {
    const text = await readFile(target.fsPath, "utf8");
    return { getText: () => text };
  });
  platform.commands.executeCommand.mockImplementation(async (command: string) =>
    command === "vscode.executeDocumentSymbolProvider"
      ? [{ name: "greet", kind: 12, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 28 } } }]
      : undefined);
  panel.setText("Improve greet in @src/greet.ts please");
  await receive({ type: "deepReview" });
  platform.commands.executeCommand.mockReset();
  const view = messages.filter(m => m.type === "deepView").at(-1).view;
  const rows: Array<{ label: string; status: string; reason?: string }> = view.manifest.rows;
  // The referenced files carry their content, so the outline of one file adds
  // nothing the model cannot read there; the section is gone (#119). The mock
  // provider answers, so absence is the bundle's decision, not the LSP's.
  expect(rows.some((r) => r.label === "your draft")).toBe(true);
  expect(rows.some((r) => r.label === "the referenced files" && r.status === "included")).toBe(true);
  for (const absent of ["the code outline", "the agent session", "the editor diagnostics"]) {
    expect(rows.some((r) => r.label === absent), absent).toBe(false);
  }
  expect(rows.some((r) => r.reason === "nothing to include")).toBe(false);
});
it("shares instruction files only after consent", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const instructionsRow = () => messages.filter(m => m.type === "deepView").at(-1).view.manifest.rows.find((r: { label: string }) => r.label === "the project instruction files");
  expect(instructionsRow()).toMatchObject({ status: "left out", reason: "the privacy settings exclude code" });
  consent = { version: 1, decision: "accepted", decidedAt: "2026-11-28T00:00:00.000Z" };
  panel.setText("Add greet to another module");
  await receive({ type: "deepReview" });
  expect(instructionsRow()).toBeUndefined();
});
it("keeps the deep error action in the panel and skips the notification for a missing CLI", async () => {
  platform.settings.claudePath = path.join(dir, "missing-claude");
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const view = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(view).toMatchObject({ state: "error", actionable: false,
    error: { action: "set-cli-path", actionLabel: ACTION_LABELS["set-cli-path"] } });
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
});
it("reports a quick review failure as unavailable without a popup", async () => {
  quickImpl = async () => { throw new Error("worker unavailable"); };
  panel.setText("Add greet to an appropriate module");
  await (panel as unknown as TestPanel).runReview("quick");
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "error", score: null });
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "error", error: "worker unavailable" }));
  expect(platform.window.showErrorMessage).not.toHaveBeenCalled();
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
});
it("reports a rewrite failure in the panel with the setting action for a missing CLI", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  platform.settings.claudePath = path.join(dir, "missing-claude");
  await receive({ type: "improve" });
  const err = messages.filter(m => m.type === "rewriteError").at(-1);
  expect(err).toMatchObject({ text: "Add greet to an appropriate module",
    action: "set-cli-path", actionLabel: ACTION_LABELS["set-cli-path"] });
  expect(err.error).toBe("The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
});
it("runs a valid panel error action and ignores unknown ones", async () => {
  platform.commands.executeCommand.mockClear();
  await receive({ type: "feedbackAction", action: "open-settings" });
  await receive({ type: "feedbackAction", action: "rm -rf" });
  expect(platform.commands.executeCommand.mock.calls).toEqual([["workbench.action.openSettings", "promptPreflight"]]);
});
it.each(["claude", "codex"] as const)("opens the %s CLI path setting from the panel error button", async (provider) => {
  platform.settings.provider = provider;
  platform.commands.executeCommand.mockClear();
  try {
    await receive({ type: "feedbackAction", action: "set-cli-path" });
    expect(platform.commands.executeCommand).toHaveBeenCalledWith("workbench.action.openSettings",
      provider === "codex" ? "promptPreflight.codexPath" : "promptPreflight.claudePath");
  } finally {
    delete platform.settings.provider;
  }
});
it("posts the deep view again when the webview reloads, also after a send (#92)", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  messages = [];
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  expect(messages.filter(m => m.type === "deepView")).toHaveLength(1);
  await receive({ type: "send" });
  messages = [];
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  expect(messages.filter(m => m.type === "deepView")).toHaveLength(1);
});

it("sends a skipped question to the rewrite as not answered", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, skip: true }] });
  await receive({ type: "improve" });
  expect((await readFile(log, "utf8")).split("\n---\n")[1]).toContain("- Which target? The user chose not to answer this.");
  expect(messages.filter(m => m.type === "deepView").at(-1).view.qaHistory).toEqual([{ id: shown.view.openQuestions[0].id, question: "Which target?", skipped: true }]);
});
it("rejects answers for another draft or a new task, but saves them after a text edit (#99)", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const [first, second] = [shown.view.openQuestions[0].id, "unknown"];
  const stored = async () => (await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").length;
  await receive({ type: "answers", draftId: "another-draft", answers: [{ id: first, text: "src/a.ts" }] });
  expect(messages.filter(m => m.type === "answersRejected").at(-1)).toMatchObject({ draftId: shown.draftId, reason: "wrong-draft" });
  panel.setText("Improve the greeting today");
  const rejected = messages.filter(m => m.type === "answersRejected").length;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: first, text: "src/a.ts" }] });
  expect(messages.filter(m => m.type === "answersRejected")).toHaveLength(rejected);
  expect(await stored()).toBe(2);
  const after = messages.filter(m => m.type === "deepView").at(-1);
  expect(after.view).toMatchObject({ state: "stale", actionable: true, canImprove: true, qaHistory: [{ question: "Which target?", answer: "src/a.ts", skipped: false }] });
  await receive({ type: "newTask" });
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: second, text: "x" }] });
  expect(messages.filter(m => m.type === "answersRejected").at(-1).reason).toBe("stale");
  expect(await stored()).toBe(2);
  expect(messages.some(m => m.type === "rewriting")).toBe(false);
});
it("Improve after an edit rewrites the current text, and the result stays through later edits (#99)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  panel.setText("Improve the greeting in src/greet.ts");
  await receive({ type: "improve" });
  expect((await readFile(log, "utf8")).split("\n---\n")[1]).toContain("<prompt>\nImprove the greeting in src/greet.ts\n</prompt>");
  expect(messages.find(m => m.type === "improved")).toMatchObject({ text: "Improve the greeting in src/greet.ts", improved: "Add greet to [target]" });
  panel.setText("Improve the greeting in src/greet.ts today");
  await receive({ type: "useImproved" });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Add greet to [target]");
});
it("an edit during a deep review neither cancels it nor hides its result (#99)", async () => {
  panel.setText("Improve the greeting");
  const review = receive({ type: "enhance" });
  panel.setText("Improve the greeting today");
  await review;
  expect(messages.some(m => m.type === "reviewCancelled" && m.mode === "deep")).toBe(false);
  expect(messages.filter(m => m.type === "deepView").at(-1)).toMatchObject({ text: "Improve the greeting", view: { state: "ready" } });
});
it("sends a saved answer to the next deep review without a rewrite (#89)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/b.ts" }] });
  await receive({ type: "deepReview" });
  const calls = (await readFile(log, "utf8")).split("\n---\n").filter(Boolean);
  expect(calls).toHaveLength(2);
  expect(calls[1]).toContain("Q: Which target?\nA: src/b.ts");
  expect(messages.some(m => m.type === "rewriting")).toBe(false);
});
it("drops an improved prompt made before new answers until Improve runs again (#89)", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  await receive({ type: "improve" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/a.ts" }] });
  const setTexts = () => messages.filter(m => m.type === "setText").length;
  const before = setTexts();
  await receive({ type: "useImproved" });
  expect(setTexts()).toBe(before);
});

it("loads a recorded question's options for the amend card, also from an earlier round (#98)", async () => {
  await writeFile(platform.settings.claudePath as string, loggingCli(path.join(dir, "stdin.log")));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const id = shown.view.openQuestions[0].id;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id, text: "src/a.ts", option: 0 }] });
  await receive({ type: "deepReview" });
  const later = messages.filter(m => m.type === "deepView").at(-1);
  expect(later.view.qaHistory).toEqual([{ id, question: "Which target?", answer: "src/a.ts", skipped: false }]);
  await receive({ type: "amendOptions", draftId: later.draftId, questionId: id });
  const card = messages.filter(m => m.type === "amendCard").at(-1);
  expect(card).toMatchObject({
    draftId: later.draftId, questionId: id, question: "Which target?", why: "Locate the change",
    options: ["src/a.ts", "src/b.ts"], answer: { text: "src/a.ts", option: 0 }, skipped: false,
  });
  // A skipped question's card carries no old answer.
  await receive({ type: "answers", draftId: later.draftId, answers: [{ id: later.view.openQuestions[0].id, skip: true }] });
  const skippedId = later.view.openQuestions[0].id;
  await receive({ type: "amendOptions", draftId: later.draftId, questionId: skippedId });
  const skipCard = messages.filter(m => m.type === "amendCard").at(-1);
  expect(skipCard).toMatchObject({ questionId: skippedId, skipped: true });
  expect(skipCard).not.toHaveProperty("answer");
});

it("rejects the amend card for an unknown or open question, for another draft, and while a review runs (#98)", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const openId = shown.view.openQuestions[0].id;
  await receive({ type: "amendOptions", draftId: shown.draftId, questionId: "nope" });
  expect(messages.filter(m => m.type === "amendRejected").at(-1)).toMatchObject({ draftId: shown.draftId, questionId: "nope", reason: "unknown-or-open-id" });
  await receive({ type: "amendOptions", draftId: shown.draftId, questionId: openId });
  expect(messages.filter(m => m.type === "amendRejected").at(-1).reason).toBe("unknown-or-open-id");
  await receive({ type: "amendOptions", draftId: "another-draft", questionId: openId });
  expect(messages.filter(m => m.type === "amendRejected").at(-1)).toMatchObject({ draftId: shown.draftId, reason: "wrong-draft" });

  const reviews = (panel as unknown as { store: { reviews: JsonlRepository<unknown> } }).store.reviews;
  const byDraft = reviews.byDraft.bind(reviews);
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let gated = false;
  vi.spyOn(reviews, "byDraft").mockImplementation(async (draft: string) => {
    if (!gated) { gated = true; await gate; }
    return byDraft(draft);
  });
  const review = receive({ type: "deepReview" });
  await receive({ type: "amendOptions", draftId: shown.draftId, questionId: openId });
  expect(messages.filter(m => m.type === "amendRejected").at(-1)).toMatchObject({ draftId: shown.draftId, questionId: openId, reason: "busy" });
  release();
  await review;
});

it("saves an amended answer, shows it in the history, drops the improved prompt and runs no model call (#98)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  await receive({ type: "improve" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const id = shown.view.openQuestions[0].id;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id, text: "src/a.ts", option: 0 }] });
  await receive({ type: "amendAnswer", draftId: shown.draftId, questionId: id, text: "src/b.ts", option: 1 });
  const calls = async () => (await readFile(log, "utf8")).split("\n---\n").filter(Boolean);
  expect(await calls()).toHaveLength(2);
  const stored = JSON.parse((await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1)!);
  expect(stored).toMatchObject({ id, answer: { text: "src/b.ts", option: 1 }, amendedAt: stored.ts });
  const after = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(after.qaHistory).toEqual([{ id, question: "Which target?", answer: "src/b.ts", skipped: false }]);
  expect(after.canImprove).toBe(true);
  const setTexts = () => messages.filter(m => m.type === "setText").length;
  const before = setTexts();
  await receive({ type: "useImproved" });
  expect(setTexts()).toBe(before);
});

it("rejects an amend for an open question, an unknown question and a bad choice, without storing anything (#98)", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const stored = async () => (await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").length;
  expect(await stored()).toBe(1);
  await receive({ type: "amendAnswer", draftId: shown.draftId, questionId: shown.view.openQuestions[0].id, text: "src/a.ts" });
  expect(messages.filter(m => m.type === "amendRejected").at(-1).reason).toBe("unknown-or-open-id");
  await receive({ type: "amendAnswer", draftId: "another", questionId: "nope", text: "x" });
  expect(messages.filter(m => m.type === "amendRejected").at(-1).reason).toBe("wrong-draft");
  expect(await stored()).toBe(1);
});

it("lets a skipped question gain a real answer from the history (#98)", async () => {
  await writeFile(platform.settings.claudePath as string, loggingCli(path.join(dir, "stdin.log")));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const id = shown.view.openQuestions[0].id;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id, skip: true }] });
  expect(messages.filter(m => m.type === "deepView").at(-1).view.qaHistory).toEqual([{ id, question: "Which target?", skipped: true }]);
  await receive({ type: "amendAnswer", draftId: shown.draftId, questionId: id, text: "src/b.ts", option: 1 });
  expect(messages.filter(m => m.type === "deepView").at(-1).view.qaHistory).toEqual([{ id, question: "Which target?", answer: "src/b.ts", skipped: false }]);
  const stored = JSON.parse((await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1)!);
  expect(stored).toMatchObject({ id, answer: { text: "src/b.ts" }, amendedAt: expect.any(String) });
  expect(stored).not.toHaveProperty("skippedAt");
});

it("deletes a recorded answer: it leaves the history and the shown review's question reopens (#98)", async () => {
  await writeFile(platform.settings.claudePath as string, loggingCli(path.join(dir, "stdin.log")));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  await receive({ type: "improve" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const id = shown.view.openQuestions[0].id;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id, text: "src/a.ts", option: 0 }] });
  await receive({ type: "deleteAnswer", draftId: shown.draftId, questionId: id });
  const after = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(after.qaHistory).toEqual([]);
  expect(after.openQuestions.map((q: { id: string }) => q.id)).toEqual([id]);
  const stored = JSON.parse((await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").at(-1)!);
  expect(stored).toMatchObject({ id, deletedAt: expect.any(String) });
  expect(stored).not.toHaveProperty("answer");
  const setTexts = () => messages.filter(m => m.type === "setText").length;
  const before = setTexts();
  await receive({ type: "useImproved" });
  expect(setTexts()).toBe(before);
});

it("deletes an answer from an earlier round, and the next review may re-ask it (#98)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const id = shown.view.openQuestions[0].id;
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id, text: "src/a.ts", option: 0 }] });
  await receive({ type: "deepReview" });
  const later = messages.filter(m => m.type === "deepView").at(-1);
  expect(later.view.qaHistory).toEqual([{ id, question: "Which target?", answer: "src/a.ts", skipped: false }]);
  await receive({ type: "deleteAnswer", draftId: later.draftId, questionId: id });
  const after = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(after.qaHistory).toEqual([]);
  expect(after.openQuestions.map((q: { id: string }) => q.id)).not.toContain(id);
  await receive({ type: "deepReview" });
  const calls = (await readFile(log, "utf8")).split("\n---\n").filter(Boolean);
  expect(calls).toHaveLength(3);
  expect(calls[1]).toContain("Q: Which target?\nA: src/a.ts");
  expect(calls[2]).not.toContain("src/a.ts");
});
it("offers Improve after a review without questions (#89)", async () => {
  await writeFile(platform.settings.claudePath as string, `#!/usr/bin/env node
process.stdin.resume(); process.stdin.on("end", () => {
  const result = process.argv.join(" ").includes("improvedPrompt") ? { improvedPrompt: "Add greet to src/a.ts" } : { issues: [], questions: [], assumptions: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`);
  panel.setText("Add greet to src/a.ts");
  await receive({ type: "enhance" });
  expect(messages.filter(m => m.type === "deepView").at(-1).view.canImprove).toBe(true);
  await receive({ type: "improve" });
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to src/a.ts");
});
it("Improve with no answers keeps placeholders and stores nothing", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  await receive({ type: "improve" });
  expect((await readFile(log, "utf8")).split("\n---\n")[1]).toContain("No questions have been answered.");
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  expect((await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n")).toHaveLength(1);
});
it("logs and ignores invalid messages, including a stale protocol version", async () => {
  await receive({ type: "ready", version: PROTOCOL_VERSION + 1 });
  await receive({ type: "input", text: 3 });
  expect(messages).toHaveLength(0);
  expect(debug.event).toHaveBeenCalledWith("ui.invalid_message", { "prompt_preflight.reason": "version-mismatch" }, "warn");
  expect(debug.event).toHaveBeenCalledWith("ui.invalid_message", { "prompt_preflight.reason": "input.text-not-string" }, "warn");
});
it("runs one local quick review at a time and starts the pending snapshot after the stale run finishes", async () => {
  let resolveFirst!: (map: LearnedQuickMap) => void;
  const calls: string[] = [];
  let first = true;
  quickImpl = (text) => {
    calls.push(text);
    if (first) {
      first = false;
      return new Promise((resolve) => { resolveFirst = resolve; });
    }
    return Promise.resolve(makeQuickMap(text));
  };
  const firstText = "Add greet to src/a.ts and test the result";
  panel.setText(firstText);
  const pending = (panel as unknown as TestPanel).runReview("quick");
  panel.setText("A much longer different draft with new words");
  resolveFirst(makeQuickMap(firstText));
  await pending;
  await vi.waitFor(() => expect(calls).toHaveLength(1));
  expect(debug.quickEvaluation).toHaveBeenCalledWith(expect.objectContaining({ status: "stale_discarded" }));
  expect(messages.some(m => m.type === "score" && m.state === "scored")).toBe(false);
});

it("logs the full workbench map and metadata for each finished quick review", async () => {
  const map = makeQuickMap("Add greet to src/a.ts and test the result", {
    leafEvidence: [{ key: "systemContext::Affected area", leaf: "Affected area", detail: "systemContext", conditional: false, probability: 0.9, rawProbability: 0.91, threshold: 0.3, present: true, parts: [] }],
    modelHash: "model-hash",
    score: 56,
    level: "needs-work",
    tops: { context: 10, changeReq: 10, successCriterions: 15 },
    provider: { usage: null, latencyMs: 17 },
  });
  quickImpl = async () => map;
  panel.setText("Add greet to src/a.ts and test the result");
  await (panel as unknown as TestPanel).runReview("quick");
  expect(debug.quickEvaluation).toHaveBeenCalledWith({
    status: "delivered",
    promptHash: map.promptHash,
    latencyMs: 17,
    evaluation: map,
  });
});

it("keeps the previous quick review state while an edit is pending and across a send", async () => {
  panel.setText("Add a test in src/login.ts that expects a 200 status");
  await (panel as unknown as TestPanel).runReview("quick");
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "scored", score: { score: 100 } });
  panel.setText("Add a test in src/login.ts that expects a 404 status");
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "stale", score: { score: 100 } });
  await receive({ type: "send" });
  expect(messages.filter(m => m.type === "score").at(-1)).toMatchObject({ state: "stale", score: { score: 100 } });
  expect((panel as unknown as { state: object }).state).toEqual({ score: "stale", quick: "idle", deep: "idle", rewrite: "idle" });
});
const taskLines = async (): Promise<Array<Record<string, unknown>>> => {
  try {
    return (await readFile(path.join(dir, "tasks.jsonl"), "utf8")).trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  } catch { return []; }
};

it("initializes a task when the draft reaches 15 characters and lands on a placeholder after a reload", async () => {
  panel.setText("Fix the login bug");
  await new Promise(resolve => setTimeout(resolve, 20));
  let events = await taskLines();
  expect(events.map(e => e.kind)).toEqual(["started", "draft-updated"]);
  expect(events[0]).toMatchObject({ title: "Fix the login…", folderUri: `file://${dir}`.toLowerCase(), draftId: expect.any(String) });
  panel.setText("Fix the login bug in src/auth");
  await new Promise(resolve => setTimeout(resolve, 320));
  events = await taskLines();
  expect(events.filter(e => e.kind === "draft-updated")).toHaveLength(2);
  // A reload lands on an ephemeral placeholder: nothing restores by itself.
  messages = [];
  reloadPanel();
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  expect(messages.some(m => m.type === "setText")).toBe(false);
  expect(messages.some(m => m.type === "deepView")).toBe(false);
});

it("initializes a task on a deep review of a shorter draft", async () => {
  panel.setText("Fix login");
  await receive({ type: "deepReview" });
  const events = await taskLines();
  expect(events.map(e => e.kind)).toEqual(["started", "draft-updated"]);
  expect(events[0]).toMatchObject({ title: "Fix login" });
  // The review of that draft belongs to the task's draft.
  const review = JSON.parse((await readFile(path.join(dir, "reviews.jsonl"), "utf8")).trim());
  expect(review.draftId).toBe(events[0].draftId);
});

it("initializes a task on a send of a shorter draft", async () => {
  panel.setText("Fix login");
  await receive({ type: "send" });
  const events = await taskLines();
  expect(events.map(e => e.kind)).toEqual(["started", "draft-updated"]);
  const sent = JSON.parse((await readFile(path.join(dir, "sends.jsonl"), "utf8")).trim());
  expect(sent.draftId).toBe(events[0].draftId);
});

it("keeps the task, draft and Q&A intact across sends, with per-send counters (#92)", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/b.ts", option: 1 }] });
  await receive({ type: "send" });
  // The send posts no clearing setText: the draft stays as it is.
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Improve the greeting");
  // The rewrite still works on the same review and Q&A.
  await receive({ type: "improve" });
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  await receive({ type: "send" });
  const sendEvents = events.filter(e => e.event === "send");
  expect(sendEvents).toHaveLength(2);
  expect(sendEvents[1].draftId).toBe(sendEvents[0].draftId);
  expect(sendEvents[0].sendId).not.toBe(sendEvents[1].sendId);
  expect(sendEvents[0]).toMatchObject({ quickReviews: 0, deepReviews: 1, preflightInputTokens: 12, preflightOutputTokens: 7, firstScore: null, finalScore: null });
  expect(sendEvents[1]).toMatchObject({ quickReviews: 0, deepReviews: 0, preflightInputTokens: 12, preflightOutputTokens: 7, firstScore: null });
  const stored = (await readFile(path.join(dir, "sends.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  expect(stored.map(s => s.draftId)).toEqual([sendEvents[0].draftId, sendEvents[1].draftId]);
});

it("shows the task title once the task exists and nothing for the placeholder", async () => {
  panel.setText("Fix the login bug");
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(messages.filter(m => m.type === "taskTitle").at(-1)).toMatchObject({ title: "Fix the login…" });
  const fresh = reloadPanel();
  messages = [];
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  expect(messages.some(m => m.type === "taskTitle")).toBe(false);
  void fresh;
});

it("a new task starts a placeholder with nothing inherited", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/b.ts", option: 1 }] });
  await receive({ type: "newTask" });
  expect(messages.some(m => m.type === "taskSwitched")).toBe(true);
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("");
  expect(messages.filter(m => m.type === "taskTitle").at(-1)).toMatchObject({ title: null });
  // The old task's review view is gone, also for a webview that reloads now.
  messages = [];
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  expect(messages.some(m => m.type === "deepView")).toBe(false);
  // Typing after the switch initializes a second task with a fresh draft id.
  panel.setText("Add greet to src/greet.ts today");
  await new Promise(resolve => setTimeout(resolve, 20));
  const started = (await taskLines()).filter(e => e.kind === "started");
  expect(started).toHaveLength(2);
  expect(started[1].draftId).not.toBe(started[0].draftId);
  expect(started[1].title).toBe("Add greet to…");
});

it("the catalog lists the workspace's tasks newest first", async () => {
  panel.setText("Improve the greeting");
  await new Promise(resolve => setTimeout(resolve, 20));
  await receive({ type: "newTask" });
  panel.setText("Add greet to src/greet.ts today");
  await new Promise(resolve => setTimeout(resolve, 20));
  const catalog = messages.filter(m => m.type === "taskCatalog").at(-1);
  expect(catalog.tasks.map((t: { title: string }) => t.title)).toEqual(["Add greet to…", "Improve the…"]);
  expect(catalog.tasks[0].draftId).not.toBe(catalog.tasks[1].draftId);
  expect(catalog.current).toBe(catalog.tasks[0].taskId);
});

it("lists a task for the same folder opened under a different path casing", async () => {
  panel.setText("Improve the greeting");
  await new Promise(resolve => setTimeout(resolve, 20));
  const questions = new JsonlRepository<Question>(path.join(dir, "questions.jsonl"));
  const reviews = new JsonlRepository<DeepReviewRecord>(path.join(dir, "reviews.jsonl"));
  // A window that opened the same folder with the other path casing.
  const other = new PromptPanel(platform.Uri.file(dir) as vscode.Uri, { root: dir.toUpperCase(), context: () => ({}), notes: () => "", paths: () => paths } as unknown as WorkspaceIndex, log, sends, debug, usageRecovery,
    { reviews, questions, consent: () => consent },
    new TaskService(tasks, { deleteStores: { questions, reviews, sends } }), quickEngine);
  messages = [];
  other.resolveWebviewView(view());
  await receive({ type: "ready", version: PROTOCOL_VERSION });
  const catalog = messages.filter(m => m.type === "taskCatalog").at(-1);
  expect(catalog.tasks.map((t: { title: string }) => t.title)).toEqual(["Improve the…"]);
});

it("resumes a task with its draft, Q&A and rewrite, and it accepts new work", async () => {
  const log = path.join(dir, "stdin.log");
  await writeFile(platform.settings.claudePath as string, loggingCli(log));
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/b.ts", option: 1 }] });
  await receive({ type: "improve" });
  await receive({ type: "newTask" });
  panel.setText("Add greet to src/greet.ts today");
  await new Promise(resolve => setTimeout(resolve, 20));
  const firstTask = (await taskLines()).find(e => e.kind === "started" && e.title === "Improve the…");
  assert.ok(firstTask, "task A was initialized");
  const firstTaskId = firstTask.id;
  messages = [];
  await receive({ type: "openTask", taskId: firstTaskId });
  expect(messages.filter(m => m.type === "taskSwitched").at(-1)).toBeTruthy();
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Improve the greeting");
  const view = messages.filter(m => m.type === "deepView").at(-1);
  expect(view.view.state).toBe("ready");
  expect(view.view.qaHistory).toEqual([{ id: shown.view.openQuestions[0].id, question: "Which target?", answer: "src/b.ts", skipped: false }]);
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  expect(messages.filter(m => m.type === "taskCatalog").at(-1).current).toBe(firstTaskId);
  // The resumed task accepts new work again.
  await receive({ type: "improve" });
  expect(messages.filter(m => m.type === "improved")).toHaveLength(2);
  // An unknown task id changes nothing.
  const before = messages.length;
  await receive({ type: "openTask", taskId: "no-such-task" });
  expect(messages.length).toBe(before);
});

it("resets to a placeholder when the stored tasks are cleared, instead of appending to a dead task", async () => {
  panel.setText("Improve the greeting");
  await new Promise(resolve => setTimeout(resolve, 20));
  await tasks.clear();
  messages = [];
  await (panel as unknown as { forgetStoredTasks(): Promise<void> }).forgetStoredTasks();
  panel.setText("Add greet to src/greet.ts today");
  await new Promise(resolve => setTimeout(resolve, 20));
  // The panel re-initializes a task instead of writing into the cleared one.
  const started = (await taskLines()).filter(e => e.kind === "started");
  expect(started).toHaveLength(1);
  expect(started[0].title).toBe("Add greet to…");
  expect(messages.some(m => m.type === "taskTitle" && m.title === "Add greet to…")).toBe(true);
});

it("resuming during a pending initialization keeps the resumed task", async () => {
  panel.setText("Add greet to src/greet.ts today");
  await new Promise(resolve => setTimeout(resolve, 20));
  const firstTaskId = (await taskLines()).filter(e => e.kind === "started")[0].id;
  await receive({ type: "newTask" });
  // Slow the next initialization so it resolves after the resume.
  const service = (panel as unknown as { tasks: TaskService }).tasks;
  const initialize = service.initialize.bind(service);
  vi.spyOn(service, "initialize").mockImplementationOnce((async (...args: unknown[]) => {
    await new Promise(resolve => setTimeout(resolve, 50));
    return initialize(...args as [string, string, string]);
  }));
  panel.setText("Fix the login bug");
  await receive({ type: "openTask", taskId: firstTaskId });
  await new Promise(resolve => setTimeout(resolve, 100));
  // The resumed task wins; the late initialization must not adopt itself.
  expect((panel as unknown as { taskId?: string }).taskId).toBe(firstTaskId);
  expect((panel as unknown as { task?: { title?: string } }).task?.title).toBe("Add greet to…");
});

it("renames a task from the catalog and updates the working task's label", async () => {
  panel.setText("Improve the greeting");
  await new Promise(resolve => setTimeout(resolve, 20));
  const taskId = (await taskLines()).filter(e => e.kind === "started")[0].id;
  messages = [];
  await receive({ type: "renameTask", taskId, title: "Login redesign" });
  expect(messages.filter(m => m.type === "taskCatalog").at(-1).tasks[0].title).toBe("Login redesign");
  expect(messages.filter(m => m.type === "taskTitle").at(-1)).toMatchObject({ title: "Login redesign" });
  // The uuid behind the key never changes.
  expect((await taskLines()).filter(e => e.kind === "started")[0].id).toBe(taskId);
  // Unknown id: nothing changes.
  const before = messages.length;
  await receive({ type: "renameTask", taskId: "no-such-task", title: "Whatever" });
  expect(messages.length).toBe(before);
});

it("deletes one task with everything it holds, and the working task lands on a placeholder", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  await receive({ type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/b.ts", option: 1 }] });
  panel.setText("Add greet to src/greet.ts today");
  await receive({ type: "newTask" });
  panel.setText("Add greet to src/greet.ts again");
  await new Promise(resolve => setTimeout(resolve, 20));
  const events = await taskLines();
  const startedEvents = events.filter(e => e.kind === "started");
  assert.ok(startedEvents.length >= 2, "two tasks were initialized");
  const workingId = startedEvents.at(-1)!.id;
  const otherId = startedEvents[0].id;
  const otherDraftId = startedEvents[0].draftId;
  const counts = async (file: string) => (await readFile(path.join(dir, file), "utf8")).trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
  expect((await counts("questions.jsonl")).some(q => q.draftId === otherDraftId)).toBe(true);
  messages = [];
  await receive({ type: "deleteTask", taskId: otherId });
  // The deleted task and its draft's records are gone from every store.
  expect((await counts("tasks.jsonl")).every(e => e.id !== otherId)).toBe(true);
  expect((await counts("questions.jsonl")).every(q => q.draftId !== otherDraftId)).toBe(true);
  const catalog = messages.filter(m => m.type === "taskCatalog").at(-1);
  expect(catalog.tasks.map((t: { taskId: string }) => t.taskId)).toEqual([workingId]);
  expect(catalog.current).toBe(workingId);
  // Deleting the working task lands on a placeholder.
  await receive({ type: "deleteTask", taskId: workingId });
  expect(messages.filter(m => m.type === "taskSwitched").length).toBeGreaterThanOrEqual(1);
  expect(messages.filter(m => m.type === "taskTitle").at(-1)).toMatchObject({ title: null });
  const finalCatalog = messages.filter(m => m.type === "taskCatalog").at(-1);
  expect(finalCatalog.tasks).toEqual([]);
  // A second click changes nothing.
  messages = [];
  await receive({ type: "deleteTask", taskId: workingId });
  expect(messages.some(m => m.type === "taskSwitched")).toBe(false);
});

it("grounds the options of a lookup question in workspace file names, never secret files (#16)", async () => {  await writeFile(platform.settings.claudePath as string, `#!/usr/bin/env node
process.stdin.resume(); process.stdin.on("end", () => {
  const result = { issues: [], questions: [
    { question: "Where is the greet function?", why: "Locate the change", options: ["src/a.ts"] },
    { question: "Where are the credentials stored?", why: "Locate the secret", options: ["config"] },
  ], assumptions: [] };
  console.log(JSON.stringify({ result: JSON.stringify(result), usage: { input_tokens: 12, output_tokens: 7 }, total_cost_usd: 0.002 }));
});
`);
  paths = ["src/Greet.ts", "test/greet.test.ts", "credentials.json", "README.md"];
  panel.setText("Change the greeting");
  await receive({ type: "deepReview" });
  const [greet, secret] = messages.filter(m => m.type === "deepView").at(-1).view.openQuestions;
  expect(greet).toMatchObject({ options: ["src/Greet.ts", "test/greet.test.ts"], optionsFrom: "workspace" });
  expect(secret).toMatchObject({ options: ["config"] });
  expect(secret).not.toHaveProperty("optionsFrom");
});
it("refuses answers when a new task starts while the session loads, and stores a double Submit once", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const message = { type: "answers", draftId: shown.draftId, answers: [{ id: shown.view.openQuestions[0].id, text: "src/a.ts" }] };
  const reviews = (panel as unknown as { store: { reviews: JsonlRepository<unknown> } }).store.reviews;
  const byDraft = reviews.byDraft.bind(reviews);
  vi.spyOn(reviews, "byDraft").mockImplementationOnce(async (id: string) => { await receive({ type: "newTask" }); return byDraft(id); });
  await receive(message);
  expect(messages.filter(m => m.type === "answersRejected").at(-1).reason).toBe("stale");
  const lines = async () => (await readFile(path.join(dir, "questions.jsonl"), "utf8")).trim().split("\n").length;
  expect(await lines()).toBe(1);

  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const next = messages.filter(m => m.type === "deepView").at(-1);
  const again = { type: "answers", draftId: next.draftId, answers: [{ id: next.view.openQuestions[0].id, text: "src/a.ts" }] };
  await Promise.all([receive(again), receive(again)]);
  expect(messages.filter(m => m.type === "answersRejected").at(-1).reason).toBe("busy");
  expect(await lines()).toBe(3);
});
it("ignores a deep review request while a Submit saves, and always answers the webview after a Submit", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const shown = messages.filter(m => m.type === "deepView").at(-1);
  const answer = (id: string) => ({ type: "answers", draftId: shown.draftId, answers: [{ id, text: "src/a.ts" }] });
  const store = (panel as unknown as { store: { reviews: JsonlRepository<unknown>; questions: JsonlRepository<unknown> } }).store;
  const reviewLines = async () => (await readFile(path.join(dir, "reviews.jsonl"), "utf8")).trim().split("\n").length;

  const append = store.questions.append.bind(store.questions);
  vi.spyOn(store.questions, "append").mockImplementationOnce(async (e) => { await receive({ type: "enhance" }); panel.setText("Improve the greeting today"); return append(e); });
  await receive(answer(shown.view.openQuestions[0].id));
  expect(await reviewLines()).toBe(1);
  const after = messages.filter(m => m.type === "deepView").at(-1);
  expect(after.view.qaHistory).toHaveLength(1);
  expect(messages.some(m => m.type === "rewriting")).toBe(false);

  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  const next = messages.filter(m => m.type === "deepView").at(-1);
  vi.spyOn(store.questions, "append").mockRejectedValueOnce(new Error("disk full"));
  await receive(answer(next.view.openQuestions[0].id));
  expect(messages.filter(m => m.type === "answersRejected").at(-1).reason).toBe("error");
});

it("sends follow-ups to one task session, and New Task creates a separate Claude conversation", async () => {
  platform.settings.sendTo = "terminal";
  panel.setText("First task prompt");
  await receive({ type: "send" });
  panel.setText("Now add a test\nKeep the same context");
  await receive({ type: "send" });
  const recorded = (await sends.list()).events;
  expect(recorded).toHaveLength(2);
  expect(recorded[1].sessionId).toBe(recorded[0].sessionId);
  expect(recorded[1].id).not.toBe(recorded[0].id);
  expect(platform.window.createTerminal).toHaveBeenCalledOnce();
  expect(platform.window.terminals[0].sendText).toHaveBeenCalledWith("\x1b[200~Now add a test\nKeep the same context\x1b[201~", true);
  expect(events.filter(e => e.event === "send").every(e => e.agentUsageScope === "session")).toBe(true);
  await receive({ type: "newTask" });
  panel.setText("Another experiment task");
  await receive({ type: "send" });
  expect(platform.window.createTerminal).toHaveBeenCalledTimes(2);
  expect((await sends.list()).events[2].sessionId).not.toBe(recorded[0].sessionId);
});
