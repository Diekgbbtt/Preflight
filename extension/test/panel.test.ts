import { mkdtemp, writeFile, chmod, rm, readFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { hashPrompt, type SendRecord } from "@prompt-preflight/core";
import { JsonlRepository } from "../src/repository";
import { NOOP_DEBUG_TRACE, NOOP_REVIEW_TRACE } from "../src/debug/types";
import { AgentUsageRecovery } from "../src/agentUsageRecovery";
import { PromptPanel } from "../src/panel";
import type { WorkspaceIndex } from "../src/workspace";
import { StudyLog } from "../src/studyLog";
import type * as vscode from "vscode";

const platform = vi.hoisted(() => {
  const settings: Record<string, unknown> = {};
  const uri = (fsPath: string) => ({ fsPath, toString: () => `file://${fsPath}` });
  return { settings, Uri: { file: uri, joinPath: (base: { fsPath: string }, ...parts: string[]) => uri([base.fsPath, ...parts].join("/")), parse: uri },
    workspace: { getConfiguration: () => ({ get: (key: string, fallback: unknown) => settings[key] ?? fallback }) },
    env: { clipboard: { writeText: vi.fn(async () => {}) }, openExternal: vi.fn() },
    commands: { executeCommand: vi.fn() },
    window: {
      showWarningMessage: vi.fn<() => Promise<string | undefined>>(async () => "Send anyway"),
      showErrorMessage: vi.fn(), showInformationMessage: vi.fn(),
      createTerminal: vi.fn(() => ({ show: vi.fn() })),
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
type TestPanel = { runReview(mode: "quick" | "deep"): Promise<unknown>; captureAgentUsage(links: { draftId: string; sendId: string; sessionId: string }): Promise<void> };
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "preflight-panel-"));
  platform.settings.gateSending = false;
  platform.settings.sendTo = "clipboard";
  platform.settings.quickReviewOnPause = true; // Even a legacy opt-in must not start inference.
  platform.env.clipboard.writeText.mockClear(); platform.window.showWarningMessage.mockClear();
  platform.window.createTerminal.mockClear(); platform.window.showErrorMessage.mockClear();
  const cli = path.join(dir, "fake-claude");
  await writeFile(cli, '#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({result:JSON.stringify(process.argv.join(" ").includes("improvedPrompt")?{improvedPrompt:"Add greet to [target]"}:process.argv.join(" ").includes("contextGaps")?{issues:[],questions:[{question:"Which target?",why:"Locate the change",options:[]}],assumptions:[],contextGaps:[]}:{dimensions:{target:25,action:25,scope:25,done:25},issues:[],questions:[]}),usage:{input_tokens:12,output_tokens:7},total_cost_usd:0.002})));\n');
  await chmod(cli, 0o755);
  platform.settings.claudePath = cli;
  events = []; messages = [];
  const log = { enabled: true, participant: "", getEvents: async () => events, writeOnce: async (event: string, links: unknown, data: unknown, id: string) => { if (!events.some(e => e.id === id)) events.push({ event, ...links as object, ...data as object, id }); return true; }, write: async (event: string, links: unknown, data: unknown) => { events.push({ event, ...links as object, ...data as object }); } } as unknown as StudyLog;
  const uri = platform.Uri.file(dir) as vscode.Uri;
  sends = new JsonlRepository(path.join(dir, "sends.jsonl"));
  traces = [];
  debug = { ...NOOP_DEBUG_TRACE, event: vi.fn(), startReview: vi.fn(() => {
    const trace = { ...NOOP_REVIEW_TRACE, llm: vi.fn(NOOP_REVIEW_TRACE.llm), parsed: vi.fn(), end: vi.fn(), error: vi.fn(), health: vi.fn() };
    traces.push(trace);
    return trace;
  }) };
  panel = new PromptPanel(uri, { root: dir, context: () => ({}), notes: () => "" } as unknown as WorkspaceIndex, log, sends, debug, new AgentUsageRecovery({ storagePath: dir, log, homeDir: path.join(dir, "home") }));
  panel.resolveWebviewView({ webview: { options: {}, cspSource: "", asWebviewUri: () => "", postMessage: (m: unknown) => messages.push(m), onDidReceiveMessage: (fn: typeof receive) => { receive = fn; } }, onDidChangeVisibility: () => {} } as unknown as vscode.WebviewView);
});
afterEach(async () => {
  panel.setText("");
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
it("keeps explicit model observations linked to later sends", async () => {
  platform.settings.gateSending = true;
  panel.setText("Add a test in src/login.ts that expects a 200 status");
  await (panel as unknown as TestPanel).runReview("quick");
  await receive({ type: "send" });
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
  const send = events.find(e => e.event === "send");
  expect(send).toMatchObject({ firstScore: 100, finalScore: 100, scoreSource: "quick", preflightInputTokens: 12, preflightOutputTokens: 7, agentInputTokens: null });
  for (const event of events) expect(event.sendId).toBe(send.sendId);
  expect(events.map(e => e.event)).toEqual(["score", "review", "send"]);
  expect(messages.some(m => m.type === "score" && m.state === "scored")).toBe(true);
});
it("keeps typing advice quiet until a pause and ignores malformed bridge messages", async () => {
  vi.useFakeTimers();
  try {
    await receive(null); await receive({ type: "input", text: 3 }); await receive({ type: "unknown" });
    panel.setText("Improve it");
    expect(messages.filter(m => m.type === "analysis").at(-1).feedback).toBeNull();
    await vi.advanceTimersByTimeAsync(10000);
    expect(messages.filter(m => m.type === "analysis").at(-1).feedback.findings.length).toBeGreaterThan(0);
    expect(events).toHaveLength(0);
    expect(Object.keys((panel as unknown as { running: object }).running)).toEqual([]);
  } finally { vi.useRealTimers(); }
});
it("discards a completed review after the draft changes", async () => {
  panel.setText("Add greet to src/a.ts and test the result");
  const pending = (panel as unknown as TestPanel).runReview("quick");
  panel.setText("A different draft");
  await pending;
  expect(events).toHaveLength(0);
  expect(messages.some(m => m.type === "score" && m.state === "scored")).toBe(false);
});
it("Send does not wait for a running model review", async () => {
  platform.settings.gateSending = true;
  panel.setText("Add greet to src/a.ts and test the result");
  const pending = (panel as unknown as TestPanel).runReview("quick");
  await receive({ type: "send" }); await pending;
  expect(events.filter(e => e.event === "score")).toHaveLength(0);
  expect(events.filter(e => e.event === "send")).toHaveLength(1);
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
  expect(send.preflightInputTokens).toBe(12);
});

it("preserves the separate rewrite workflow without a deep score", async () => {
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const deep = messages.find(m => m.type === "review" && m.mode === "deep").review;
  expect(deep).not.toHaveProperty("score"); expect(deep).not.toHaveProperty("improvedPrompt");
  await receive({ type: "improve" });
  expect(messages.find(m => m.type === "improved").improved).toBe("Add greet to [target]");
  await receive({ type: "useImproved" });
  expect(messages.filter(m => m.type === "setText").at(-1).text).toBe("Add greet to [target]");
});
it("uses local warnings for opt-in confirmation without calling the model", async () => {
  platform.settings.gateSending = true;
  await writeFile(platform.settings.claudePath as string, '#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({result:"not json"})));\n');
  panel.setText("Improve it");
  await receive({ type: "send" });
  expect(platform.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining("local checks"), { modal: true }, "Send anyway");
  expect(events.find(e => e.event === "send").finalScore).toBeNull();
  expect(events.some(e => e.event === "review" || e.event === "score")).toBe(false);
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

it("publishes local advice even when a fast Send is declined", async () => {
  vi.useFakeTimers();
  try {
    platform.settings.gateSending = true;
    platform.window.showWarningMessage.mockResolvedValueOnce(undefined);
    panel.setText("Improve it");
    await receive({ type: "send" });
    await vi.advanceTimersByTimeAsync(300);
    expect(messages.filter(m => m.type === "analysis").at(-1).feedback.findings.length).toBeGreaterThan(0);
    expect(messages.filter(m => m.type === "sending").at(-1).busy).toBe(false);
    expect(platform.env.clipboard.writeText).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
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

it("Enhance explicitly reviews and rewrites without changing the draft until applied", async () => {
  panel.setText("Improve the greeting");
  await receive({ type: "enhance" });
  expect(events.filter(e => e.event === "review")).toHaveLength(2);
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
it("traces explicit quick, Enhance and rewrite calls without health probes", async () => {
  panel.setText("Add greet to an appropriate module");
  await (panel as unknown as TestPanel).runReview("quick");
  await receive({ type: "enhance" });
  expect(debug.startReview).toHaveBeenCalledTimes(3);
  for (const [index, mode] of ["quick", "deep", "improve"].entries()) {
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
  : { issues: [], questions: [{ question: "Where?", why: "Locate the change", options: [] }], assumptions: [], contextGaps: [] };
console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text: JSON.stringify(response) } }));
console.log(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 5, output_tokens: 3 } }));
`, { mode: 0o755 });
  platform.settings.provider = "codex";
  platform.settings.codexPath = binary;
  try {
    panel.setText("Add a greeting");
    await receive({ type: "enhance" });
    expect(messages.find(message => message.type === "improved")?.improved).toBe("Add greet to [target]");
    expect(events.filter(event => event.event === "review").map(event => event.provider)).toEqual(["codex", "codex"]);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});

it.each(["claude", "codex"] as const)("shows the correct install action for an absent %s CLI", async (provider) => {
  platform.settings.provider = provider;
  platform.settings[`${provider}Path`] = path.join(dir, "missing-agent");
  platform.env.openExternal.mockClear();
  platform.window.showWarningMessage.mockResolvedValueOnce("Install CLI");
  try {
    panel.setText("Improve the greeting");
    await receive({ type: "enhance" });
    expect(messages.find(message => message.type === "review" && message.code === "provider-missing")?.error)
      .toContain(provider === "codex" ? "Codex CLI" : "Claude Code CLI");
    expect(platform.env.openExternal).toHaveBeenCalledWith(expect.objectContaining({ fsPath: provider === "codex"
      ? "https://developers.openai.com/codex/cli" : "https://code.claude.com/docs/en/overview" }));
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
  expect(messages.find(message => message.type === "review" && message.code === "auth-missing")?.error)
    .toContain("Sign in to Claude Code");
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
    expect(messages.find(message => message.type === "review" && message.code === "quota")?.error)
      .toContain("Codex reached a usage or billing limit");
    expect(JSON.stringify(messages)).not.toContain("PRIVATE_DIAGNOSTIC");
    expect(events).toEqual([]);
  } finally {
    delete platform.settings.provider;
    delete platform.settings.codexPath;
  }
});
