import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { hideSpawnDir, neutralizeMentions, spawnDirSpellings } from "./claudeCli";
import { mapError } from "./errors";
import type { ModelProfile, ModelProvider, ProfileValidation } from "./model";
import type { LlmTrace } from "./observability";
import type { ModelRequest, ModelResponse } from "./review";
import { extractJson } from "./schema";

export const CODEX_TIMEOUT_MS = 120_000;

// Pinned to the same conservative window as Claude until the Codex model matrix
// exposes a real context size. A zero budget makes every deep review too large.
const CODEX_MAX_CONTEXT_TOKENS = 200_000;

function validateCodexProfile(profile: ModelProfile): ProfileValidation {
  if (profile.provider !== "codex") return { ok: false, message: "The Codex adapter requires a Codex profile." };
  if (!profile.model.trim()) return { ok: false, message: "Model must not be empty." };
  if (!profile.thinkingEffort.trim()) return { ok: false, message: "Thinking effort must not be empty." };
  return { ok: true };
}

function buildArgs(profile: ModelProfile, systemFile: string, schemaFile?: string): string[] {
  const args = [
    "--ask-for-approval", "never",
    "exec", "--json", "--ephemeral", "--skip-git-repo-check", "--ignore-user-config", "--ignore-rules",
    "--sandbox", "read-only", "--color", "never",
    "--disable", "shell_tool", "--disable", "apps", "--disable", "hooks",
    "-c", 'web_search="disabled"',
    "-c", "project_doc_max_bytes=0",
    "-c", `model_instructions_file=${JSON.stringify(systemFile)}`,
    "-c", `model_reasoning_effort=${JSON.stringify(profile.thinkingEffort)}`,
    `--model=${profile.model}`,
  ];
  if (schemaFile) args.push("--output-schema", schemaFile);
  args.push("-");
  return args;
}

interface CodexEvent {
  type: string;
  item?: { type?: string; text?: string };
  usage?: { input_tokens?: number; output_tokens?: number; cost_usd?: number };
  error?: { message?: string };
  message?: string;
}

function readEvents(stdout: string): CodexEvent[] {
  return stdout.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const event = JSON.parse(line) as CodexEvent | null;
    if (!event || typeof event.type !== "string") throw new SyntaxError("Invalid Codex event JSON");
    return event;
  });
}

function eventFailure(events: CodexEvent[]): string | undefined {
  return [...events].reverse().find(event => event.type === "turn.failed")?.error?.message ??
    [...events].reverse().find(event => event.type === "error")?.message;
}

function parseResponse(events: CodexEvent[], structured: boolean): ModelResponse {
  const completed = [...events].reverse().find(event => event.type === "turn.completed");
  if (!completed) throw new Error(eventFailure(events) || "Empty output from Codex");
  const text = [...events].reverse().find(event => event.type === "item.completed" && event.item?.type === "agent_message")?.item?.text;
  if (typeof text !== "string" || !text.trim()) throw new SyntaxError("Empty Codex result");
  // With an output schema the last agent message is pure JSON. For callers
  // without a schema, accept the same fenced JSON as the existing reviewers.
  const result = structured ? JSON.parse(text) : extractJson(text);
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new SyntaxError("Invalid Codex result JSON");

  const usage = completed.usage;
  const inputTokens = usage?.input_tokens;
  const outputTokens = usage?.output_tokens;
  if (typeof inputTokens !== "number" || typeof outputTokens !== "number" ||
      !Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens) || inputTokens < 0 || outputTokens < 0) {
    throw new SyntaxError("Invalid Codex usage JSON");
  }
  const costUsd = usage?.cost_usd;
  return { text, inputTokens, outputTokens,
    costUsd: typeof costUsd === "number" && Number.isFinite(costUsd) && costUsd >= 0 ? costUsd : 0 };
}

interface CodexOptions { codexPath?: string; cwd?: string; trace?: LlmTrace }

export function createCodexProvider(profile: ModelProfile, options: CodexOptions): ModelProvider {
  return {
    capabilities: {
      structuredOutput: true,
      thinkingEffort: true,
      maxContextTokens: CODEX_MAX_CONTEXT_TOKENS,
      cost: { inputPerMTok: 0, outputPerMTok: 0 },
      supportsInstructionFiles: true,
    },
    validateProfile: validateCodexProfile,
    complete: (request, signal) => completeCodex(profile, options, request, signal),
  };
}

async function completeCodex(profile: ModelProfile, options: CodexOptions, request: ModelRequest, signal?: AbortSignal): Promise<ModelResponse> {
  let dir: string | undefined;
  const started = performance.now();
  const trace = options.trace;
  try {
    if (signal?.aborted) throw Object.assign(new Error("cancelled"), { code: "cancelled" });
    const validation = validateCodexProfile(profile);
    if (!validation.ok || request.model !== profile.model) throw new Error("Unknown model provider configuration");
    dir = mkdtempSync(path.join(tmpdir(), "prompt-preflight-codex-"));
    const spellings = spawnDirSpellings(dir);
    const systemFile = path.join(dir, "instructions.txt");
    writeFileSync(systemFile, request.system, { mode: 0o600 });
    const schemaFile = request.responseSchema ? path.join(dir, "response-schema.json") : undefined;
    if (schemaFile) writeFileSync(schemaFile, JSON.stringify(request.responseSchema), { mode: 0o600 });
    const args = buildArgs(profile, systemFile, schemaFile);
    const configuredPath = options.codexPath || "codex";
    const executable = /[/\\]/.test(configuredPath) ? path.resolve(options.cwd ?? process.cwd(), configuredPath) : configuredPath;
    const payload = neutralizeMentions(request.user);
    trace?.request(request, profile);
    const response = await new Promise<ModelResponse>((resolve, reject) => {
      const child = execFile(executable, args, {
        cwd: dir, signal, timeout: CODEX_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024, windowsHide: true,
      }, (error, stdout, stderr) => {
        trace?.stdout(stdout);
        if (stderr) trace?.stderr(stderr);
        try {
          if (signal?.aborted) throw Object.assign(new Error("cancelled"), { code: "cancelled" });
          if (error) {
            let providerMessage: string | undefined;
            try { providerMessage = eventFailure(readEvents(stdout)); } catch { /* Use stderr for unstructured failures. */ }
            const failure = Object.assign(new Error(providerMessage || stderr.trim() || "Codex CLI exited unsuccessfully."), {
              code: (error as NodeJS.ErrnoException).code, killed: error.killed, signal: error.signal,
            });
            throw failure;
          }
          resolve(hideSpawnDir(parseResponse(readEvents(stdout), !!schemaFile), spellings));
        } catch (failure) { reject(failure); }
      });
      trace?.process(args, dir!, child.pid);
      trace?.stdin(payload);
      child.stdin?.on("error", () => { /* The process callback reports the failure. */ });
      child.stdin?.end(payload, "utf8");
    });
    trace?.response(response, performance.now() - started);
    return response;
  } catch (failure) {
    const error = mapError(failure);
    trace?.error(error, performance.now() - started, { aborted: error.code === "cancelled", timedOut: error.code === "timeout" });
    throw error;
  } finally {
    if (dir) {
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* Best effort on exit. */ }
    }
  }
}
