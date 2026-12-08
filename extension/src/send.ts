import * as vscode from "vscode";
import { randomUUID } from "node:crypto";
import * as path from "node:path";
import type { ProviderId } from "@prompt-preflight/core";

/** Quote a string for POSIX shells: 'it'\''s'. */
export function shellQuote(s: string): string {
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

function folder(cwd: vscode.TerminalOptions["cwd"]): string {
  const value = typeof cwd === "string" ? cwd : cwd?.fsPath;
  return value ? path.resolve(value) : "";
}

/** Only terminals launched for this task are eligible; never guess the latest chat. */
function taskTerminal(cwd: string | undefined, draftId: string, participant: string): vscode.Terminal | undefined {
  const cli = vscode.workspace.getConfiguration("promptPreflight").get<string>("claudePath", "claude");
  return (vscode.window.terminals ?? []).find(terminal => {
    if (terminal.exitStatus !== undefined) return false;
    const options = terminal.creationOptions as vscode.TerminalOptions;
    return options.env?.PREFLIGHT_DRAFT_ID === draftId &&
      options.env?.PREFLIGHT_STUDY_PARTICIPANT === participant &&
      !!options.env?.PREFLIGHT_AGENT_SESSION_ID && options.shellPath === cli && folder(options.cwd) === folder(cwd);
  });
}

export interface ClaudeSendSession {
  sessionId: string;
  draftId: string;
  participant: string;
  terminal?: vscode.Terminal;
}

/** Select before persisting intent; a terminal closing during that write must fail closed. */
export function prepareClaudeSession(cwd: string | undefined, draftId: string, participant = ""): ClaudeSendSession {
  const terminal = taskTerminal(cwd, draftId, participant);
  const options = terminal?.creationOptions as vscode.TerminalOptions | undefined;
  return { sessionId: options?.env?.PREFLIGHT_AGENT_SESSION_ID || randomUUID(), draftId, participant, terminal };
}

/** Bracketed paste keeps multiline prompts as one input; control sequences cannot escape the paste. */
export function terminalPrompt(text: string): string {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)) {
    throw new Error("The prompt contains terminal control characters. Use Copy and inspect the text before pasting.");
  }
  return `\x1b[200~${text.replace(/\r\n?/g, "\n")}\x1b[201~`;
}

/** Claude follow-ups reuse the live task terminal. Closing it starts a fresh session on the next send. */
export async function sendPrompt(text: string, cwd: string | undefined, target: "terminal" | "clipboard", provider: ProviderId = "claude", sessionId?: string, onClosed?: () => void, session?: ClaudeSendSession): Promise<"terminal" | "clipboard"> {
  const cfg = vscode.workspace.getConfiguration("promptPreflight");
  if (target === "clipboard") {
    await vscode.env.clipboard.writeText(text);
    return "clipboard";
  }
  const claude = provider === "claude";
  const cli = cfg.get<string>(claude ? "claudePath" : "codexPath", provider);
  const existing = claude ? session?.terminal : undefined;
  if (session && session.sessionId !== sessionId) throw new Error("The Claude session changed. Send again.");
  if (existing && (existing.exitStatus !== undefined || taskTerminal(cwd, session!.draftId, session!.participant) !== existing)) {
    throw new Error("The Claude terminal closed or changed. Send the prompt again.");
  }
  const terminal = existing ?? vscode.window.createTerminal({
    name: `${claude ? "Claude Code" : "Codex"} (Preflight)`, cwd, shellPath: cli,
    shellArgs: claude ? [...(sessionId ? ["--session-id", sessionId] : []), "--", text] : [text],
    env: claude && sessionId ? { PREFLIGHT_AGENT_SESSION_ID: sessionId,
      ...(session ? { PREFLIGHT_DRAFT_ID: session.draftId, PREFLIGHT_STUDY_PARTICIPANT: session.participant } : {}) } : undefined,
  });
  if (existing) terminal.sendText(terminalPrompt(text), true);
  if (onClosed) {
    const subscription = vscode.window.onDidCloseTerminal(closed => {
      if (closed === terminal) { subscription.dispose(); onClosed(); }
    });
  }
  terminal.show();
  return "terminal";
}
