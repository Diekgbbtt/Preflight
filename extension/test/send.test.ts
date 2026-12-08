import { beforeEach, expect, it, vi } from "vitest";
const platform = vi.hoisted(() => {
  const terminals: any[] = [];
  const closed: Array<(terminal: any) => void> = [];
  const settings: Record<string, string> = { claudePath: "/bin/claude" };
  return {
    settings, closed,
    workspace: { getConfiguration: () => ({ get: (key: string, fallback: string) => settings[key] ?? fallback }) },
    env: { clipboard: { writeText: vi.fn() } },
    window: { terminals,
      createTerminal: vi.fn((options: unknown) => {
        const terminal = { creationOptions: options, exitStatus: undefined, show: vi.fn(), sendText: vi.fn() };
        terminals.push(terminal); return terminal;
      }),
      onDidCloseTerminal: (callback: (terminal: any) => void) => { closed.push(callback); return { dispose: vi.fn() }; },
    },
  };
});
vi.mock("vscode", () => platform);
import { prepareClaudeSession, sendPrompt, terminalPrompt } from "../src/send";
beforeEach(() => { platform.window.terminals.length = 0; platform.closed.length = 0; vi.clearAllMocks(); platform.settings.claudePath = "/bin/claude"; });
async function send(text: string, draft = "task-1", cwd = "/repo", participant = "p1") {
  const session = prepareClaudeSession(cwd, draft, participant);
  await sendPrompt(text, cwd, "terminal", "claude", session.sessionId, undefined, session);
  return session;
}
it("reuses the task's terminal and ID and submits multiline text as one bracketed paste", async () => {
  const first = await send("Fix the test");
  const next = await send("Follow up: it's `quoted`\nwith another line");
  expect(next.sessionId).toBe(first.sessionId);
  expect(platform.window.createTerminal).toHaveBeenCalledOnce();
  expect(platform.window.terminals[0].sendText).toHaveBeenCalledWith("\x1b[200~Follow up: it's `quoted`\nwith another line\x1b[201~", true);
});
it("starts fresh for another task, workspace, participant or executable", async () => {
  const first = await send("First");
  expect((await send("New task", "task-2")).sessionId).not.toBe(first.sessionId);
  expect((await send("Other folder", "task-1", "/other")).sessionId).not.toBe(first.sessionId);
  expect((await send("Other participant", "task-1", "/repo", "p2")).sessionId).not.toBe(first.sessionId);
  platform.settings.claudePath = "/other/claude";
  expect((await send("Other CLI")).sessionId).not.toBe(first.sessionId);
});
it("starts fresh after terminal exit and rejects a close between selection and handoff", async () => {
  const first = await send("First");
  const selected = prepareClaudeSession("/repo", "task-1", "p1");
  platform.window.terminals[0].exitStatus = { code: 0 };
  await expect(sendPrompt("Late", "/repo", "terminal", "claude", selected.sessionId, undefined, selected)).rejects.toThrow("closed or changed");
  expect(platform.window.createTerminal).toHaveBeenCalledOnce();
  expect((await send("Next")).sessionId).not.toBe(first.sessionId);
});
it("rediscovers restored terminal metadata without a process-local session registry", async () => {
  platform.window.terminals.push({ creationOptions: { cwd: "/repo", shellPath: "/bin/claude", env: {
    PREFLIGHT_DRAFT_ID: "task-1", PREFLIGHT_AGENT_SESSION_ID: "restored-session", PREFLIGHT_STUDY_PARTICIPANT: "p1",
  } }, show: vi.fn(), sendText: vi.fn() });
  expect((await send("Continue")).sessionId).toBe("restored-session");
  expect(platform.window.createTerminal).not.toHaveBeenCalled();
});
it("leaves clipboard and Codex handoff independent of Claude terminal reuse", async () => {
  await send("First");
  await sendPrompt("Copy", "/repo", "clipboard");
  expect(platform.env.clipboard.writeText).toHaveBeenCalledWith("Copy");
  await sendPrompt("Codex", "/repo", "terminal", "codex");
  expect(platform.window.createTerminal).toHaveBeenCalledTimes(2);
  expect(platform.window.terminals[0].sendText).not.toHaveBeenCalled();
});
it("preserves newlines and refuses terminal control characters", () => {
  expect(terminalPrompt("one\r\ntwo")).toBe("\x1b[200~one\ntwo\x1b[201~");
  expect(() => terminalPrompt("escape \x1b[201~oops")).toThrow("control characters");
});
it("notifies every tracked send when the shared terminal closes", async () => {
  const session = await send("First");
  const closed = vi.fn();
  await sendPrompt("Next", "/repo", "terminal", "claude", session.sessionId, closed, prepareClaudeSession("/repo", "task-1", "p1"));
  platform.closed.forEach(callback => callback(platform.window.terminals[0]));
  expect(closed).toHaveBeenCalledOnce();
});
