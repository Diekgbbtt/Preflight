/**
 * Model provider contract: profiles, settings shape, pure profile resolution
 * and the provider factory. The Claude adapter itself lives in claudeCli.ts.
 */

import type { ModelRequest, ModelResponse, ReviewMode } from "./review";
import { createClaudeProvider } from "./claudeCli";
import { createCodexProvider } from "./codexCli";
import type { LlmTrace } from "./observability";

export type ProviderId = "claude" | "codex";

/**
 * Provider-native thinking effort. The value is passed through to the
 * inference request unchanged; each provider validates its own vocabulary.
 */
export type ThinkingEffort = string;

export interface ModelProfile {
  provider: ProviderId;
  model: string;
  thinkingEffort: ThinkingEffort;
}

/** Plain settings object the extension builds from vscode.workspace.getConfiguration. */
export interface Config {
  provider: ProviderId;
  model: string;
  thinkingEffort: ThinkingEffort;
  quickModel: string;
  deepModel: string;
  claudePath: string;
  codexPath?: string;
}

export interface ModelCapabilities {
  structuredOutput: boolean;
  thinkingEffort: boolean;
  maxContextTokens: number;
  /** USD per million tokens. */
  cost: { inputPerMTok: number; outputPerMTok: number };
  supportsInstructionFiles: boolean;
}

export type ProfileValidation = { ok: true } | { ok: false; message: string };

export interface ModelProvider {
  readonly capabilities: ModelCapabilities;
  validateProfile(profile: ModelProfile): ProfileValidation;
  complete(request: ModelRequest, signal?: AbortSignal): Promise<ModelResponse>;
}

/**
 * Resolves the mode's explicit profile from settings.
 * Provider is global only; model prefers the mode override, then the global
 * model, then the mode default (haiku for quick, sonnet for deep).
 */
export function resolveProfile(settings: Config, mode: ReviewMode): ModelProfile {
  const override = (mode === "quick" ? settings.quickModel : settings.deepModel).trim();
  const model = override || settings.model.trim() || (settings.provider === "codex" ? "gpt-5.4" : mode === "quick" ? "haiku" : "sonnet");
  return { provider: settings.provider, model, thinkingEffort: settings.thinkingEffort };
}

/** Factory, not a service: binds a resolved profile to a provider adapter. */
export function createProvider(profile: ModelProfile, config: Config, execution?: { cwd?: string; trace?: LlmTrace }): ModelProvider {
  if (profile.provider === "claude") return createClaudeProvider(profile, { ...config, ...execution });
  if (profile.provider === "codex") return createCodexProvider(profile, { ...config, ...execution });
  throw new Error(`Unknown model provider: ${String(profile.provider)}. Use "claude" or "codex".`);
}
