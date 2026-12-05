# Ticket 82: fail-closed CLI-not-found mechanism - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the configured coding agent's CLI is missing, every model call and the terminal send fail closed with one fixed panel sentence that names the exact path setting and the "full path" requirement, with a "Set CLI path" action, for Claude and Codex alike.

**Architecture:** The error taxonomy in `core/src/errors.ts` gains a `set-cli-path` action and provider-aware fixed sentences keyed by a small provider meta table. The panel stops sending `provider-missing` to a notification popup and renders the message plus action button in the webview for all three model paths. The terminal send gains a pre-spawn presence check (`core/src/cliPath.ts`) and a provider-aware spawn. Spec: `docs/plans/ticket-82-cli-not-found.md`.

**Tech Stack:** TypeScript, Vitest, VS Code extension API, plain-JS webview (`extension/media/panel.js`, no build step).

**Worktree:** `/Users/diekgbbtt/preFlight/.worktrees/ticket-82-cli-not-found` (branch `ticket/82-cli-not-found`). All commands below run from that directory.

**Conventions to respect** (from `CLAUDE.md` and the codebase):

- Core stays free of `vscode` imports.
- `extension/media/panel.js` is plain JS; keep the textarea and `.backdrop` CSS metrics identical. The new `sendError` block sits after the actions row, so the editor metrics do not move.
- Protocol additions are additive optional fields and one new message type: no `PROTOCOL_VERSION` bump.
- Feedback messages are fixed sentences; they never contain stderr, prompt text, or raw paths from errors.
- Gate before every completion claim: `npm run typecheck && npm test && npm run build`.

---

### Task 1: Core error layer - `set-cli-path` action and approved sentences

**Files:**
- Modify: `core/src/errors.ts`
- Modify: `core/test/errors.test.ts`
- Modify: `core/test/codexCli.test.ts:73`

- [ ] **Step 1: Write the failing tests in `core/test/errors.test.ts`**

Update the import block at the top of the file to add `cliMissingError`:

```ts
import {
  ACTION_LABELS,
  cliMissingError,
  exceedsBudget,
  exceedsContext,
  feedbackLogMessage,
  feedbackMessage,
  isFeedbackError,
  isRetryable,
  mapError,
} from "../src/errors";
```

In `describe("mapError")`, change the first `it.each` row from:

```ts
["ENOENT missing binary", raw('Claude Code CLI not found at "/no/such/claude".', { code: "ENOENT" }), "provider-missing", "install-cli"],
```

to:

```ts
["ENOENT missing binary", raw('Claude Code CLI not found at "/no/such/claude".', { code: "ENOENT" }), "provider-missing", "set-cli-path"],
```

In `describe("ACTION_LABELS")`, change the expected object: replace `"install-cli": "Install CLI",` with `"set-cli-path": "Set CLI path",`.

In `describe("checkHealth")`, rename and update the missing-CLI test:

```ts
it("maps a missing CLI to provider-missing with set-cli-path", async () => {
  const { exec } = execResult(Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" }));
  const result = await checkHealth(provider, profile, "claude", exec);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.code).toBe("provider-missing");
    expect(result.error.action).toBe("set-cli-path");
  }
});
```

Add a new describe block after `describe("feedbackLogMessage")` (before `describe("exceedsContext")`):

```ts
describe("cliMissingError", () => {
  it("carries the approved fail-closed sentence for each provider", () => {
    const claude = cliMissingError("claude");
    expect(claude).toMatchObject({ code: "provider-missing", action: "set-cli-path", retryable: false });
    expect(claude.message).toBe("The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
    const codex = cliMissingError("codex");
    expect(codex).toMatchObject({ code: "provider-missing", action: "set-cli-path", retryable: false });
    expect(codex.message).toBe("The Codex CLI was not found. Set promptPreflight.codexPath in settings to the full path of the codex executable.");
  });
});
```

- [ ] **Step 2: Update `core/test/codexCli.test.ts:73`**

Change:

```ts
await expect(provider.complete(request)).rejects.toMatchObject({ code: "provider-missing", action: "install-cli" });
```

to:

```ts
await expect(provider.complete(request)).rejects.toMatchObject({ code: "provider-missing", action: "set-cli-path" });
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run core/test/errors.test.ts core/test/codexCli.test.ts`
Expected: FAIL (missing `cliMissingError` export; `set-cli-path` is not a known action yet).

- [ ] **Step 4: Implement in `core/src/errors.ts`**

Replace the `"install-cli"` member of `FeedbackAction` and its label. The union becomes:

```ts
export type FeedbackAction =
  | "open-settings"
  | "set-cli-path"
  | "fix-permissions"
  | "retry"
  | "reduce-context"
  | "dismiss";
```

`ACTION_LABELS` becomes:

```ts
export const ACTION_LABELS: Record<FeedbackAction, string> = {
  "open-settings": "Open Settings",
  "set-cli-path": "Set CLI path",
  "fix-permissions": "Fix Permissions",
  retry: "Retry",
  "reduce-context": "Reduce Context",
  dismiss: "Dismiss",
};
```

Add the provider meta table right after `ACTION_LABELS`:

```ts
/** Per-provider display name, executable name, and CLI path setting. */
const PROVIDER_META: Record<ProviderId, { name: string; executable: string; pathSetting: string }> = {
  claude: { name: "Claude Code", executable: "claude", pathSetting: "promptPreflight.claudePath" },
  codex: { name: "Codex", executable: "codex", pathSetting: "promptPreflight.codexPath" },
};
```

In `providerErrorMessage`, replace the `const name = provider === "codex" ? "Codex" : "Claude Code";` line and the `if (error.action === "install-cli")` branch so the function becomes:

```ts
export function providerErrorMessage(error: FeedbackError, provider?: ProviderId): string {
  const message = feedbackMessage(error).message;
  if (!provider) return message;
  const meta = PROVIDER_META[provider];
  if (error.code === "auth-missing") {
    const signIn = provider === "codex" ? "codex login" : "claude, then /login";
    return `Sign in to ${meta.name} (${signIn}) and check that your account has access. Local checks are still available.`;
  }
  if (error.code === "quota") {
    return `${meta.name} reached a usage or billing limit. Check your plan or choose another review provider. Local checks are still available.`;
  }
  if (error.action === "set-cli-path") {
    return `The ${meta.name} CLI was not found. Set ${meta.pathSetting} in settings to the full path of the ${meta.executable} executable.`;
  }
  return message;
}
```

Add the fail-closed constructor after `providerErrorMessage`:

```ts
/** The fixed fail-closed error for an absent coding-agent CLI (#82). */
export function cliMissingError(provider: ProviderId): FeedbackError {
  const error: FeedbackError = { code: "provider-missing", message: "", action: "set-cli-path", retryable: false };
  return { ...error, message: providerErrorMessage(error, provider) };
}
```

In `mapError`, change the ENOENT branch:

```ts
  // 2. Missing binary.
  if (code === "ENOENT") {
    return { ...makeError("provider-missing"), action: "set-cli-path" };
  }
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run core/test/errors.test.ts core/test/codexCli.test.ts`
Expected: PASS (all tests green).

- [ ] **Step 6: Check for leftover references and run the whole core suite**

Run: `grep -rn "install-cli" core/ && npx vitest run core/test/`
Expected: grep finds nothing (exit code 1, which is fine); vitest core suite PASS.

- [ ] **Step 7: Commit**

```bash
git add core/src/errors.ts core/test/errors.test.ts core/test/codexCli.test.ts
git commit -m "feat(core): fail closed on a missing CLI with a provider-aware set-cli-path action"
```

---

### Task 2: CLI presence helper (`core/src/cliPath.ts`)

**Files:**
- Create: `core/src/cliPath.ts`
- Create: `core/test/cliPath.test.ts`
- Modify: `core/src/index.ts` (add one export line after line 6, `export * from "./errors";`)

- [ ] **Step 1: Write the failing test `core/test/cliPath.test.ts`**

```ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { cliPresent } from "../src/cliPath";

describe("cliPresent", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "preflight-clipath-"));
  });
  afterEach(() => {
    // The temp dir is disposable; no cleanup beyond the process exit is needed for assertions.
  });

  it("finds a bare name on the given PATH", async () => {
    const dirB = path.join(dir, "b");
    await writeFile(path.join(dirB, "agent"), "#!/bin/sh\n");
    chmodSync(path.join(dirB, "agent"), 0o755);
    expect(cliPresent("agent", { env: { PATH: [path.join(dir, "a"), dirB].join(path.delimiter) } })).toBe(true);
  });

  it("returns false when no PATH directory holds the bare name", () => {
    expect(cliPresent("agent", { env: { PATH: path.join(dir, "a") } })).toBe(false);
    expect(cliPresent("agent", { env: { PATH: "" } })).toBe(false);
  });

  it("checks an absolute path on disk", async () => {
    const cli = path.join(dir, "agent");
    await writeFile(cli, "#!/bin/sh\n");
    expect(cliPresent(cli)).toBe(true);
    expect(cliPresent(path.join(dir, "missing"))).toBe(false);
  });

  it("resolves a relative separator path against the given cwd", async () => {
    await writeFile(path.join(dir, "agent"), "#!/bin/sh\n");
    expect(cliPresent("./agent", { cwd: dir })).toBe(true);
    expect(cliPresent("./agent", { cwd: path.join(dir, "nowhere") })).toBe(false);
  });

  it("rejects an empty or blank configured path", () => {
    expect(cliPresent("")).toBe(false);
    expect(cliPresent("   ")).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run core/test/cliPath.test.ts`
Expected: FAIL (module `../src/cliPath` does not exist).

- [ ] **Step 3: Create `core/src/cliPath.ts`**

```ts
/**
 * Presence check for a configured coding-agent CLI (#82), with spawn semantics:
 * an absolute or separator-containing path must exist as a file on disk, and a
 * bare name is searched on PATH the way execFile resolves it. No vscode import,
 * so core stays testable.
 */
import * as fs from "node:fs";
import * as path from "node:path";

export interface CliPresentOptions {
  /** Environment providing PATH (and PATHEXT on Windows). Defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Base directory for a relative path with a separator. Defaults to process.cwd(). */
  cwd?: string;
}

/** True when spawning the configured path would find an executable file. */
export function cliPresent(configuredPath: string, options: CliPresentOptions = {}): boolean {
  const value = configuredPath.trim();
  if (!value) return false;
  if (value.includes("/") || value.includes("\\") || path.isAbsolute(value)) {
    const resolved = path.isAbsolute(value) ? value : path.resolve(options.cwd ?? process.cwd(), value);
    try {
      return fs.statSync(resolved).isFile();
    } catch {
      return false;
    }
  }
  const env = options.env ?? process.env;
  const exts = process.platform === "win32"
    ? (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";")
    : [""];
  for (const dir of (env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      try {
        if (fs.statSync(path.join(dir, value + ext)).isFile()) return true;
      } catch {
        // Keep searching the remaining directories.
      }
    }
  }
  return false;
}
```

- [ ] **Step 4: Export it from `core/src/index.ts`**

Add after line 6 (`export * from "./errors";`):

```ts
export * from "./cliPath";
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run core/test/cliPath.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add core/src/cliPath.ts core/test/cliPath.test.ts core/src/index.ts
git commit -m "feat(core): add the cliPresent spawn-semantics presence check"
```

---

### Task 3: Protocol additions (types only)

**Files:**
- Modify: `extension/src/protocol.ts`
- Modify: `extension/test/protocol.test.ts:13`

- [ ] **Step 1: Update `extension/test/protocol.test.ts:13`**

Change:

```ts
[{ type: "feedbackAction", action: "install-cli" }],
```

to:

```ts
[{ type: "feedbackAction", action: "set-cli-path" }],
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run extension/test/protocol.test.ts`
Expected: FAIL (`install-cli` no longer in `ACTION_LABELS`, so `parseWebviewMessage` rejects it; `set-cli-path` is accepted only after the type union changes).

- [ ] **Step 3: Implement the additive shapes in `extension/src/protocol.ts`**

In `HostMessage`, change the error-bearing review variant:

```ts
  | { type: "review"; mode: ReviewMode; text: string; error: string; code?: FeedbackErrorCode; action?: FeedbackAction; actionLabel?: string }
```

Change `rewriteError`:

```ts
  | { type: "rewriteError"; text: string; error: string; action?: FeedbackAction; actionLabel?: string }
```

Change `sent` and add `sendFailed` (keep the union order, `sendFailed` after `copied`):

```ts
  | { type: "sending"; busy: boolean }
  | { type: "copied" }
  | { type: "sent"; target: SendTarget; agent?: string }
  /** #82: the terminal send failed closed before spawning; the panel renders the message and action. */
  | { type: "sendFailed"; message: string; action: FeedbackAction; actionLabel: string };
```

No `PROTOCOL_VERSION` bump: every change is additive or removes an unreachable action.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run extension/test/protocol.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add extension/src/protocol.ts extension/test/protocol.test.ts
git commit -m "feat(extension): carry error actions and sendFailed over the panel protocol"
```

---

### Task 4: Panel host - provider-aware error surfacing, panel-only for provider-missing

**Files:**
- Modify: `extension/src/panel.ts`
- Modify: `extension/test/panel.test.ts` (three existing tests rewritten, one added)

- [ ] **Step 1: Rewrite the failing host tests in `extension/test/panel.test.ts`**

Replace the test named `it.each(["claude", "codex"] as const)("shows the correct install action for an absent %s CLI", ...)` with:

```ts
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
```

Replace the test `it("shows a deep review error with exactly one action and keeps the notification", ...)` with:

```ts
it("keeps the deep error action in the panel and skips the notification for a missing CLI", async () => {
  platform.settings.claudePath = path.join(dir, "missing-claude");
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "deepReview" });
  const view = messages.filter(m => m.type === "deepView").at(-1).view;
  expect(view).toMatchObject({ state: "error", actionable: false,
    error: { action: "set-cli-path", actionLabel: ACTION_LABELS["set-cli-path"] } });
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
});
```

Replace the test `it("runs the provider-specific install action from the panel error button", ...)` with:

```ts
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
```

Add a quick-review fail-closed test after the deep one:

```ts
it("reports a quick review failure in the panel without a popup for a missing CLI", async () => {
  platform.settings.claudePath = path.join(dir, "missing-claude");
  panel.setText("Add greet to an appropriate module");
  await (panel as unknown as TestPanel).runReview("quick");
  const review = messages.filter(m => m.type === "review" && m.error).at(-1);
  expect(review).toMatchObject({ mode: "quick", code: "provider-missing",
    action: "set-cli-path", actionLabel: ACTION_LABELS["set-cli-path"] });
  expect(review.error).toBe("The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable.");
  expect(platform.window.showWarningMessage).not.toHaveBeenCalled();
});
```

Add a rewrite fail-closed test (the deep review succeeds with the fake CLI, then the rewrite runs with the CLI removed):

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run extension/test/panel.test.ts`
Expected: FAIL (the host still notifies on `provider-missing`, posts no action fields, and has no `set-cli-path` case).

- [ ] **Step 3: Implement in `extension/src/panel.ts`**

Add `cliMissingError` and `cliPresent` to the core import list (alphabetical position: after `analyzeRules` / before `deepReviewView`; `cliMissingError` and `cliPresent` keep alphabetical order among themselves).

Add a module-level helper above `PromptPanel` (near the other free functions at the bottom of the file is also acceptable; keep it next to `runFeedbackAction`):

```ts
/** The CLI path setting of a provider (#82). */
function cliPathSetting(provider?: ProviderId): string {
  return provider === "codex" ? "promptPreflight.codexPath" : "promptPreflight.claudePath";
}
```

In `reportError`, extend the post (keep the existing `dispatch` and `postScore` lines):

```ts
    this.post({
      type: "review",
      mode,
      text,
      error: providerErrorMessage(error, provider),
      code: error.code,
      action: error.action,
      actionLabel: ACTION_LABELS[error.action],
    });
```

In the rewrite catch block, extend the post:

```ts
        this.post({ type: "rewriteError", text: deep.text, error: providerErrorMessage(error, providerId),
          action: error.action, actionLabel: ACTION_LABELS[error.action] });
```

In `showFeedbackError`, add the panel-only suppression after the log line, and update the doc comment above the function to say: a missing CLI fails closed in the panel only (#82):

```ts
export function showFeedbackError(error: FeedbackError, retry?: () => void, provider?: ProviderId): void {
  console.error(feedbackLogMessage(error, randomUUID()));
  // #82: a missing CLI fails closed in the panel; the panel message and action carry the error.
  if (error.code === "provider-missing") return;
  const label = ACTION_LABELS[error.action];
  void vscode.window.showWarningMessage(providerErrorMessage(error, provider), label).then((choice) => {
    if (choice === label) runFeedbackAction(error.action, retry, provider);
  });
}
```

In `runFeedbackAction`, replace the `install-cli` case and make `fix-permissions` share the helper:

```ts
    case "set-cli-path":
      void vscode.commands.executeCommand("workbench.action.openSettings", cliPathSetting(provider));
      break;
    case "fix-permissions":
      void vscode.commands.executeCommand("workbench.action.openSettings", cliPathSetting(provider));
      break;
```

Delete the old `install-cli` case entirely (including the provider docs `openExternal` call).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run extension/test/panel.test.ts`
Expected: PASS. Note: the codex subscription/usage-limit tests still expect notifications for auth/quota codes and must keep passing.

- [ ] **Step 5: Check for leftover references**

Run: `grep -rn "install-cli" extension/ e2e/`
Expected: no matches.

- [ ] **Step 6: Commit**

```bash
git add extension/src/panel.ts extension/test/panel.test.ts
git commit -m "feat(extension): surface a missing CLI in the panel only, with the set-cli-path action"
```

---

### Task 5: Webview renders the action buttons (quick review, rewrite)

**Files:**
- Modify: `extension/media/panel.js`

No host test can drive the plain-JS webview; the protocol copy check (`extension/test/protocol.test.ts` at the bottom of the file, if present) and typecheck guard the contract. Keep `PROTOCOL_VERSION` unchanged.

- [ ] **Step 1: Extend `renderQuick` error rendering**

Change:

```js
    if (r.error) {
      body.innerHTML = `<p class="error-text">${esc(r.error)}</p>`;
      return;
    }
```

to:

```js
    if (r.error) {
      body.innerHTML = `<p class="error-text">${esc(r.error)}</p>`
        + (r.action && r.action !== "dismiss" ? `<button id="quickAction" class="secondary">${esc(r.actionLabel || "")}</button>` : "");
      const action = body.querySelector("#quickAction");
      if (action) /** @type {HTMLElement} */ (action).onclick = () => vscode.postMessage({ type: "feedbackAction", action: r.action });
      return;
    }
```

- [ ] **Step 2: Extend the rewrite error block in `renderDeep`**

Change:

```js
        if (error) html += `<p class="error-text" role="status">${esc(error)}</p>`;
```

to:

```js
        if (error) {
          html += `<p class="error-text" role="status">${esc(error)}</p>`
            + (rewrite.action && rewrite.action !== "dismiss" ? `<button id="rewriteAction" class="secondary">${esc(rewrite.actionLabel || "")}</button>` : "");
        }
```

- [ ] **Step 3: Bind the rewrite action button**

Directly after the existing `#improve` binding block (after the lines that set `improve.onclick`), add:

```js
    const rewriteAction = body.querySelector("#rewriteAction");
    if (rewriteAction) /** @type {HTMLElement} */ (rewriteAction).onclick = () => vscode.postMessage({ type: "feedbackAction", action: rewrite.action });
```

- [ ] **Step 4: Run the protocol/copy checks and the extension suite**

Run: `npm run typecheck && npx vitest run extension/`
Expected: PASS (no host changes in this task; the webview is plain JS).

- [ ] **Step 5: Commit**

```bash
git add extension/media/panel.js
git commit -m "feat(extension): render the error action button for quick review and rewrite failures"
```

---

### Task 6: Fail-closed terminal send

**Files:**
- Modify: `extension/src/send.ts` (full provider-aware rewrite)
- Modify: `extension/src/panel.ts` (send flow)
- Modify: `extension/src/panel.ts` (`html()` template: one new div)
- Modify: `extension/media/panel.js` (sendFailed case + render + clearing)
- Modify: `extension/media/panel.css` (one rule)
- Modify: `extension/test/panel.test.ts` (four new send tests)

- [ ] **Step 1: Write the failing send tests in `extension/test/panel.test.ts`**

Add after the existing send tests (after `it("Send does not wait for a running model review", ...)`):

```ts
it("keeps the Claude terminal send with its session id", async () => {
  platform.settings.sendTo = "terminal";
  panel.setText("Add greet to an appropriate module");
  await receive({ type: "send" });
  expect(platform.window.createTerminal).toHaveBeenCalledWith(expect.objectContaining({
    name: "Claude Code (Preflight)",
    shellPath: platform.settings.claudePath,
    shellArgs: ["--session-id", expect.any(String), "--", "Add greet to an appropriate module"],
    env: { PREFLIGHT_AGENT_SESSION_ID: expect.any(String) },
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run extension/test/panel.test.ts`
Expected: FAIL (the send flow still spawns Claude regardless of provider, never posts `sendFailed`, and never posts `agent`).

- [ ] **Step 3: Rewrite `extension/src/send.ts`**

Full new content (keeps `shellQuote`, which stays exported for POSIX quoting needs):

```ts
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
```

- [ ] **Step 4: Update the send flow in `extension/src/panel.ts`**

In `send()`, directly after `const target = this.sendTarget();`, insert the fail-closed check:

```ts
      const provider = readModelConfig().provider;
      if (target === "terminal" && !cliPresent(this.cfg().get<string>(cliPathSetting(provider), provider), { cwd: this.workspace.root })) {
        const missing = cliMissingError(provider);
        this.post({ type: "sendFailed", message: missing.message, action: missing.action, actionLabel: ACTION_LABELS[missing.action] });
        return;
      }
```

Change the session-id line from:

```ts
      const sessionId = target === "terminal" ? randomUUID() : null;
```

to:

```ts
      const sessionId = target === "terminal" && provider === "claude" ? randomUUID() : null;
```

Change the `sendPrompt` call to pass the provider:

```ts
      await sendPrompt(text, cwd, target, provider, sessionId ?? undefined,
          tracking ? () => { void this.captureAgentUsage(links, cwd); } : undefined).catch(async error => {
```

Change the sent post:

```ts
      this.post({ type: "sent", target, agent: provider === "codex" ? "Codex" : "Claude Code" });
```

- [ ] **Step 5: Add the `sendError` block to the panel HTML in `panel.ts` `html()`**

After the closing `</div>` of the `.actions` div, add:

```html
  <div id="sendError" class="send-error" hidden></div>
```

- [ ] **Step 6: Handle `sendFailed` in `extension/media/panel.js`**

Add to the webview state (next to `let clipboardTarget...` near the top):

```js
  /** @type {any} */ let sendError = null; // { message, action, actionLabel }
```

Add a render helper next to `announce`:

```js
  function renderSendError() {
    const box = $("sendError");
    if (!box) return;
    if (!sendError) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = `<p class="error-text">${esc(sendError.message)}</p>`
      + (sendError.action && sendError.action !== "dismiss" ? `<button id="sendErrorAction" class="secondary">${esc(sendError.actionLabel || "")}</button>` : "");
    const action = box.querySelector("#sendErrorAction");
    if (action) /** @type {HTMLElement} */ (action).onclick = () => vscode.postMessage({ type: "feedbackAction", action: sendError.action });
  }
```

Call it from `render()` (first line after `autosize();`):

```js
  function render() {
    autosize();
    renderSendError();
    renderHighlights();
```

Clear it where transient action state clears: in the `ta.addEventListener("input", ...)` handler add `sendError = null;` after `rewrite = null;`, and in the `case "sent":` handler add `sendError = null;` after `answers = {};`.

Add the message case (before `case "copied":`):

```js
      case "sendFailed":
        sendError = m;
        break;
```

- [ ] **Step 7: Add the CSS rule to `extension/media/panel.css`**

Next to the existing `.action-status` rule:

```css
.send-error { margin: 6px 0; }
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `npx vitest run extension/test/panel.test.ts && npm run typecheck`
Expected: PASS. The clipboard-default tests are unaffected: the check runs only for the terminal target.

- [ ] **Step 9: Commit**

```bash
git add extension/src/send.ts extension/src/panel.ts extension/media/panel.js extension/media/panel.css extension/test/panel.test.ts
git commit -m "feat(extension): fail the terminal send closed and spawn the configured agent's CLI"
```

---

### Task 7: Settings copy and docs

**Files:**
- Modify: `extension/package.json` (two setting descriptions)
- Modify: `docs/USAGE.md` (lines 18, 40, 41, 87, 92)
- Modify: `README.md` (the Codex paragraph around line 74)

- [ ] **Step 1: Update the setting descriptions in `extension/package.json`**

```json
"promptPreflight.claudePath": { "type": "string", "default": "claude", "description": "Full path of the claude executable; a bare name is looked up on PATH." },
"promptPreflight.codexPath": { "type": "string", "default": "codex", "description": "Full path of the codex executable; a bare name is looked up on PATH." },
```

- [ ] **Step 2: Update `docs/USAGE.md`**

Line 18, replace:

```
Rule checks work without Claude Code. Model reviews require an installed Claude Code or Codex CLI and an authenticated account with access to the selected model. Terminal sending uses Claude Code. Set `promptPreflight.claudePath` or `promptPreflight.codexPath` if VS Code cannot find the executable. On Windows, select the native executable for CLI reviews. CLI authentication, model availability and account charges are managed outside this extension.
```

with:

```
Rule checks work without Claude Code. Model reviews require an installed Claude Code or Codex CLI and an authenticated account with access to the selected model. Terminal sending starts the configured agent's CLI. Set `promptPreflight.claudePath` or `promptPreflight.codexPath` to the full path of the executable if VS Code cannot find it; the panel names the exact setting when a CLI is missing. On Windows, select the native executable for CLI reviews. CLI authentication, model availability and account charges are managed outside this extension.
```

Lines 40-41, replace the two table rows with:

```
| `claudePath` | `claude` | Full path of the claude executable; review execution uses it directly, terminal sending launches it directly with argument arrays |
| `codexPath` | `codex` | Full path of the codex executable for model reviews and terminal sending |
```

Line 87, replace:

```
| Review CLI missing | Install the selected CLI or set `claudePath` / `codexPath` so VS Code can find it |
```

with:

```
| Review CLI missing | The panel shows the exact setting to set to the full path of the executable, for example `promptPreflight.claudePath` |
```

Line 92, replace:

```
| Terminal command fails | Check `claudePath` points to a CLI executable; use clipboard mode for other integrations |
```

with:

```
| Terminal command fails | Check the path setting points to the full path of a CLI executable; use clipboard mode for other integrations |
```

- [ ] **Step 3: Update `README.md` around line 74**

Read the surrounding paragraph first. Replace the sentence `Use clipboard sending to paste the draft into another agent.` with:

```
Terminal sending starts the configured agent's CLI; the Codex send passes the draft as its only argument. Set `promptPreflight.codexPath` to the full path of the codex executable if VS Code cannot find it.
```

Keep the rest of the paragraph unchanged.

- [ ] **Step 4: Run the full gate**

Run: `npm run typecheck && npm test && npm run build`
Expected: all green (report the counts).

- [ ] **Step 5: Commit**

```bash
git add extension/package.json docs/USAGE.md README.md
git commit -m "docs: point the CLI path settings at the full executable path"
```

---

### Task 8: Update issue #82 and report

**Files:** none in the repo (GitHub only; the operator pre-approved the body update).

- [ ] **Step 1: Write the new issue body to a temp file**

```markdown
## Problem

With the default bare-name path settings (`promptPreflight.claudePath: "claude"`, `promptPreflight.codexPath: "codex"`), the adapters look up the CLI on the extension host's `PATH`. When VS Code is started from the Dock (or restarted by an update), it does not always load the shell's `PATH`, so a CLI installed under `/opt/homebrew/bin` or `~/.local/bin` is not found.

## Requirement (authoritative, re-scoped 2026-12-05)

A graceful error handling mechanism that fails closed, coding-agent agnostic:

- When the configured provider's CLI is not found, the panel displays one fixed sentence: the agent's CLI was not found, and the exact setting (`promptPreflight.claudePath` or `promptPreflight.codexPath`) must be set to the full path of the executable.
- The panel offers one action, "Set CLI path", which opens that setting. The panel is the only surface; no notification popup.
- The mechanism covers the three model calls (quick review, deep review, Improve) and the terminal send. A missing CLI never spawns a dead terminal and never reaches the generic "Could not send the prompt" catch.
- The mechanism keys off the configured provider and works for Claude and Codex alike.

The original fallback location search (probing `/opt/homebrew/bin`, `~/.local/bin`, ...) is dropped by decision: the extension never probes install locations; it fails closed with instructions.

## Acceptance criteria

- [ ] Quick review, deep review, and Improve on a missing CLI: panel sentence names the setting and the full path; no popup; the panel action opens the setting.
- [ ] Terminal send on a missing CLI: no terminal, panel sentence and action, no generic error.
- [ ] The send spawns the configured provider's CLI: Claude with today's session behavior, Codex with the prompt as the only argument.
- [ ] No Claude-specific branch outside the adapters; the sentences, setting key, and action derive from the provider.

## Where

`core/src/errors.ts` (taxonomy), `core/src/cliPath.ts` (presence check), `extension/src/panel.ts`, `extension/src/send.ts`, `extension/media/panel.js`.
```

- [ ] **Step 2: Update the issue**

Run: `gh issue edit 82 --body-file <temp-file>`
Expected: issue #82 body now matches the shipped requirement.

- [ ] **Step 3: Final report to the operator**

Report: the worktree branch, the commit list, the gate evidence (typecheck/test/build output), and that no push, PR, or branch deletion happened. Hand over for review.

---

## Self-review

- **Spec coverage:** the approved sentences and action (Tasks 1, 4); panel-only surfacing for all three model paths (Tasks 4, 5); fail-closed send with provider-aware spawn (Task 6); presence check with spawn semantics (Task 2); settings copy (Task 7); ticket re-scope (Task 8). All spec sections map to a task.
- **Type consistency:** `cliMissingError(provider: ProviderId): FeedbackError` used in Tasks 1 and 6; `cliPathSetting(provider?: ProviderId): string` used in Tasks 4 and 6; `cliPresent(configuredPath, { cwd })` used in Task 6; protocol field names `action`/`actionLabel` identical across Tasks 3-6.
- **No placeholders:** every step contains the exact code or the exact text to write.
