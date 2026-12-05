# Ticket 82: fail-closed CLI-not-found mechanism

Date: 2026-12-05.
Status: approved by the operator in conversation; wording and scope signed off.

## Requirement

The authoritative change requirement replaces the original location-search proposal in #82.

When the coding agent CLI of the configured provider is not found, the feature fails closed:

- The panel displays one fixed sentence that names the agent, says the CLI was not found, and tells the user to set the full path of the executable in settings.
- The sentence names the exact setting key: `promptPreflight.claudePath` or `promptPreflight.codexPath`.
- The panel offers one action, "Set CLI path", which opens that setting.
- No notification popup appears for this error. The panel is the only surface.
- No fallback location search happens. The extension never probes common install directories.
- The mechanism is coding-agent agnostic: it keys off the configured provider and works for Claude and Codex alike.

Approved fixed sentences:

- Claude: "The Claude Code CLI was not found. Set promptPreflight.claudePath in settings to the full path of the claude executable."
- Codex: "The Codex CLI was not found. Set promptPreflight.codexPath in settings to the full path of the codex executable."

Operator decisions recorded during design:

- Covered paths: the three model calls (quick review, deep review, Improve) and the terminal send.
- Message surface: panel only.
- Terminal send with provider codex: spawn the codex CLI with the prompt as the only argument, no session tracking. Verified against codex-cli 0.174.0 (`codex [OPTIONS] [PROMPT]` starts the interactive session with an initial prompt; no `--session-id` flag exists).
- Issue #82's body gets updated to record the re-scoping.

## Current state on main (4f7b622)

What already works, mostly from the merged Codex provider integration:

- Both adapters map failures through `mapError`; a spawn `ENOENT` becomes `provider-missing` with action `install-cli`.
- `providerErrorMessage(error, provider)` renders provider-aware sentences.
- The error actions already open provider-specific docs or settings.
- The deep-review panel error renders its action button inside the panel.
- All three model paths route through `createProvider` for both providers.

Gaps that this ticket closes:

1. The sentence never names the setting key and never says "full path".
2. The notification popup still fires for `provider-missing` on every model path.
3. The quick-review error and the rewrite error render text without an action button.
4. The terminal send does no CLI check: a missing CLI opens a dead terminal, and the generic catch shows "Could not send the prompt. Try again."
5. `sendPrompt` reads `claudePath` even when the provider is codex, and the terminal name hardcodes Claude.

## Design

### Core error layer (core/src/errors.ts)

- Add a `set-cli-path` feedback action with label "Set CLI path".
- Map spawn `ENOENT` to `provider-missing` with action `set-cli-path`.
- Retire the now-unused `install-cli` action.
- Extend `providerErrorMessage` so the CLI-not-found sentence names the setting key and the executable name, per the approved wording above.
- `runFeedbackAction` in the panel handles `set-cli-path` by opening the provider's path setting, the way `fix-permissions` already does.

### Panel-only surfacing (extension/src/panel.ts, extension/media/panel.js)

- On `provider-missing`, the three model paths skip `showFeedbackError`; the panel carries the message and the action.
- The quick-review error and the rewrite error gain an action button. The host messages (`review` with an error, `rewriteError`) carry additive `action` and `actionLabel` fields; the webview renders the button when the action is not `dismiss` and posts the existing `feedbackAction` message.
- Error codes other than `provider-missing` keep today's behavior: notification plus panel state, unchanged.

### Fail-closed send (extension/src/send.ts, extension/src/panel.ts)

- A new pure helper module `core/src/cliPath.ts` answers whether a CLI path is present, with spawn semantics: an absolute or separator-containing path is checked on the filesystem; a bare name is searched on the extension host's `PATH`. Node APIs only, no vscode import, so core stays testable.
- Before creating the terminal, the send path checks the configured provider's CLI. On failure it posts a `sendFailed` host message with the sentence and the action, the webview renders it as an error block under the actions area, and no terminal is created. The generic catch stays for other send failures.
- The terminal becomes provider-aware: claude keeps today's arguments, session id, environment variable, and usage tracking; codex spawns with the prompt as the only argument, no session id, and no usage tracking. The terminal name follows the provider.

### Settings copy (extension/package.json, docs/USAGE.md)

- The path setting descriptions say "Full path of the claude/codex executable."

## Testing

- Core: the new action, the ENOENT mapping, both approved sentences, and the `cliPath` helper (PATH search, filesystem check, misses).
- Extension panel tests with the vscode stub: quick review and rewrite surface the button and skip the notification on `provider-missing`; deep review keeps its in-panel button and skips the notification; send with a missing CLI creates no terminal, posts `sendFailed`, and the action opens the provider's setting; send with provider codex uses `codexPath` and prompt-only arguments.
- Gate: `npm run typecheck && npm test && npm run build`.

## Out of scope

- The fallback location search from the original #82 proposal (dropped by decision).
- Activation-time health probes (the `checkHealth` wiring stays unwired).
- Codex session tracking for the terminal send (needs its own agent-usage work).
- The label renames tracked in #87.
