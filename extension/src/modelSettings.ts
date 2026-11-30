import * as vscode from "vscode";
import type { Config } from "@prompt-preflight/core";

/**
 * Reads the six model settings into a plain Config object for core.
 * Shared by extension.ts and panel.ts so the settings read lives in one place.
 */
export function readModelConfig(): Config {
  const c = vscode.workspace.getConfiguration("promptPreflight");
  const provider = c.get<"claude" | "codex">("provider", "claude");
  return {
    provider,
    model: c.get("model", ""),
    thinkingEffort: c.get<string>("thinkingEffort", "medium"),
    quickModel: c.get("quickModel", ""),
    deepModel: c.get("deepModel", ""),
    claudePath: c.get("claudePath", "claude"),
    codexPath: c.get("codexPath", "codex"),
  };
}
