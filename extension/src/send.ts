import * as vscode from "vscode";
import type { ProviderId } from "@prompt-preflight/core";

/** Quote a string for POSIX shells: 'it'\''s'. */
export function shellQuote(s: string): string {
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

/**
 * Hands the prompt to the configured coding agent's CLI (#82). Claude Code
 * starts a fresh interactive session with the session id; Codex starts its
 * interactive session with the prompt as the only argument, so it gets no
 * session id and no tracking environment.
 */
export async function sendPrompt(text: string, cwd: string | undefined, target: "terminal" | "clipboard", provider: ProviderId = "claude", sessionId?: string, onClosed?: () => void): Promise<"terminal" | "clipboard"> {
  const cfg = vscode.workspace.getConfiguration("promptPreflight");
  if (target === "clipboard") {
    await vscode.env.clipboard.writeText(text);
    return "clipboard";
  }
  const claude = provider === "claude";
  const cli = cfg.get<string>(claude ? "claudePath" : "codexPath", provider);
  const terminal = vscode.window.createTerminal({
    name: `${claude ? "Claude Code" : "Codex"} (Preflight)`, cwd, shellPath: cli,
    shellArgs: claude ? [...(sessionId ? ["--session-id", sessionId] : []), "--", text] : [text],
    env: claude && sessionId ? { PREFLIGHT_AGENT_SESSION_ID: sessionId } : undefined,
  });
  if (onClosed) {
    const subscription = vscode.window.onDidCloseTerminal(closed => {
      if (closed === terminal) { subscription.dispose(); onClosed(); }
    });
  }
  terminal.show();
  return "terminal";
}
