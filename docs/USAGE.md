# Using Prompt Preflight

This guide describes the active panel after PRs #51 and #52. The [architecture guide](ARCHITECTURE.md) distinguishes the merged control-plane components from pending panel integration.

## Install and open

Use Node.js 20 or newer, npm, and VS Code 1.90 or newer. From the repository root:

```sh
npm ci
npm run build
npm run package
code --install-extension extension/prompt-preflight-0.1.0.vsix
```

Reload VS Code if prompted. Open the Prompt Preflight activity-bar view or run **Prompt Preflight: Open** from the Command Palette. The shortcut is Cmd+Alt+P on macOS and Ctrl+Alt+P elsewhere. You can also select editor text and run **Prompt Preflight: Check Selected Text**.

Rule checks work without Claude Code. Model reviews require an installed Claude Code or Codex CLI and an authenticated account with access to the selected model. Terminal sending starts the configured agent's CLI. Set `promptPreflight.claudePath` or `promptPreflight.codexPath` to the full path of the executable if VS Code cannot find it; the panel names the exact setting when a CLI is missing. On Windows, select the native executable for CLI reviews. CLI authentication, model availability and account charges are managed outside this extension.

## Write, review and send

1. Name the target, concrete action, scope and expected result. For example: “In core/src/review.ts, add a test for malformed JSON. The test should assert that parsing throws; leave valid-response behavior unchanged.”
2. Local rules highlight missing targets, vague actions, broad scope, unclear references, missing success criteria, placeholders, risks and possible secrets. They start once the draft has four words. Highlights, notes and questions update after a short pause (800 ms by default); while you type, the last ones stay. No model is called.
3. The top status and the local Target/Action/Scope/Success-criteria checklist summarize the rule checks. When a model score arrives, the same strip shows the three rubric tops (Context, Change, Criterions) with their 0-20 values and the weighted 0-100 total. There is no automatic numeric model score.
4. **Deep review** explicitly requests a model review and then a separate improved prompt when the review identifies questions. The rewrite improves the prompt from your recorded answers and the model's prompt-engineering knowledge, in light labeled sections (Context:, Change:, Success criterions:); it omits what nobody supplied and never invents a fact, so it never asks you for details. **Use this prompt** applies the suggestion; the draft otherwise stays unchanged. The session context under the review lists only the sources that were used, cut, or left out for a stated reason; a source with nothing to include and nothing to report is not listed.
5. **Take off** or Cmd/Ctrl+Enter starts Claude for the task on its first send and sends follow-ups to the same live terminal and conversation. New Task creates a separate conversation. Closing/exiting the terminal starts fresh on the next send. Reopening a saved task reuses its terminal when it is still running, including after a VS Code reload when launch metadata is restored. Codex terminal sends still start a new session. With the clipboard destination, the same action is labeled **Copy for coding agent**. Both leave the task, its draft and its Q&A in place; start a new task from the catalog for new work. **Copy** keeps the draft in the editor and skips the study event.

Every session lives in a task. The panel labels the current task with the first words of the opening draft, at most 15 characters, ending with "…" when the draft is longer; a task starts when the draft reaches 15 characters, on a send, or on a deep review, whichever comes first, and duplicate titles gain a `#2`, `#3` suffix. A reload or a fresh open lands on an empty placeholder task, so nothing restores by itself. The **Tasks** drop-down in the panel lists past tasks of the workspace, newest first, and **New task** starts fresh work with an empty Q&A; picking a task brings back its draft, Q&A, reviews and rewrite. The pen on a catalog row opens a rename box in place, prefilled with the current key; an empty submit keeps the key, and a key another task already shows gains the next `#n`. The cross on a catalog row deletes that one task with its draft history, questions, reviews and send records; there is no confirmation and no undo. **Clear History** deletes every task with everything it holds.

Send has no confirmation by default. With `gateSending` enabled, local warnings ask for confirmation, and a stale model score refreshes through the quick lane inside the send's deadline; a failed or absent score confirms on the local warnings alone and never blocks the send. Text changed while a confirmation is open is not sent as the previously approved draft. Empty prompts are ignored. The extension has no skip or trivial execution mode.

The separately installed hook retains its opt-in symbolic gate, skip marker and trivial classification. It cannot read VS Code settings.

## Settings

All settings below have the `promptPreflight.` prefix.

| Setting | Default | Effect |
|---|---|---|
| `claudePath` | `claude` | Full path of the claude executable; review execution uses it directly, terminal sending launches it directly with argument arrays |
| `codexPath` | `codex` | Full path of the codex executable for model reviews and terminal sending |
| `provider` | `claude` | Select `claude` or `codex` for model reviews |
| `model` | empty | Fallback when a mode-specific model is empty |
| `thinkingEffort` | `medium` | Passed through to the selected CLI |
| `context.includeCode` | `prompt-files` | Policy for new context consumers after consent; the current panel does not yet attach this code context |
| `quickModel` | empty | Quick-review model override. Defaults to Claude Haiku or GPT-5.4 for Codex if no global model is set. |
| `deepModel` | empty | Detailed-review model override. Defaults to Claude Sonnet or GPT-5.4 for Codex if no global model is set. |
| `quickReviewOnPause` | `false` | Deprecated and ignored; existing opt-ins cannot trigger model calls |
| `feedbackPauseMs` | `800` | Pause before highlights and local advice update; minimum 100 ms |
| `gateSending` | `false` | Confirm when local warnings remain; never runs a model |
| `scoreThreshold` | `65` | Compatibility threshold for an explicitly supplied model score; ordinary local checks have no numeric score |
| `sendTo` | `terminal` | `terminal` or `clipboard` |
| `studyLog.enabled` | `false` | Record send events locally |
| `studyLog.participantId` | empty string | Participant label in each event |

To use local checks without automatic model calls:

```json
{
  "promptPreflight.quickReviewOnPause": false,
  "promptPreflight.sendTo": "clipboard"
}
```

Deep review calls the model only when requested. Clipboard mode is useful for other agents and shells: terminal sending launches the executable directly and has no direct integration with Claude Code or Codex chat inputs.

## Data and logging

Rules run locally. A model review sends the draft, rule messages, top-level workspace entry names and up to eight recently changed file names through the selected CLI. The active panel does not explicitly attach file contents or session transcripts. The separate context assembler, redaction, canonical file resolver and session readers have merged, but their panel integration is pending. The CLI receives `--tools ""`, `--setting-sources ""` and a custom system prompt; canonical instruction-file isolation is a planned improvement, not a verified privacy guarantee.

Secret detection reports findings but does not redact the draft or prevent an automatic or requested review from receiving it. Do not treat it as a privacy boundary. See [the improvement plan](IMPROVEMENTS.md#privacy-before-context-expansion).

When logging is enabled, the exact sent draft goes to `sends.jsonl`. Linked study events go to `study-events-v2.jsonl` under VS Code extension global storage. Score/review events contain metadata and usage, with no repeated draft. First/final scores are completed model scores or null. A send without a review has no invented score/review observation. Copy alone produces no event.

Terminal sends assign an explicit Claude session ID. When that process closes, the exact session transcript supplies separate agent input, output, cache-read and cache-creation counters. Streaming snapshots with the same message ID count once. Context-size estimates are never used as execution consumption. Cost is null unless the transcript explicitly reports it. Clipboard sends cannot automatically identify an agent session. Missing transcripts produce an unavailable observation. Pending collection is persisted before terminal handoff in `agent-usage-pending.jsonl`. Startup and a 30-second background retry recover exact-session counters, including previously logged terminal sends. Identical observations are deduplicated across restarts. Recovery keeps the participant label from the original send and never scans for a nearby unrelated session.

Usage events are cumulative snapshots (`observation: "cumulative-snapshot"`); group by Claude session ID and use the latest available session observation instead of summing follow-up events or counting a session once per send. Only confirmed terminal exit makes an observation complete. When restored terminal metadata is unavailable, counters still recover but remain partial; idle time is not treated as completion. Missing/unreadable transcripts remain retryable. Logging off prevents transcript reads and study writes; a known terminal exit can still be checkpointed for later opt-in. Recovery runs locally and never calls the LLM.

The old `study-log.jsonl` remains untouched. Its send events migrate once by deterministic line ID into the v2 log; symbolic scores are retained only as `legacyRuleScore`, never as first/final model scores. Run **Prompt Preflight: Open Study Log** to open the new file. Disabling logging stops future study events and leaves existing data in place. Send history is separate and can be cleared with **Clear History**. See [the schema](handoff/lane-3.md).

Codex reviews run in an isolated temporary directory with project instruction loading disabled. The CLI reports token counts. When it omits cost, the extension records zero in the existing numeric usage field. That value provides no billing information.

## Troubleshooting

| Symptom | Check |
|---|---|
| Review CLI missing | The panel shows the exact setting to set to the full path of the executable, for example `promptPreflight.claudePath` |
| Review sign-in or plan error | Run `codex login`, or run `claude` and enter `/login`. Confirm model access and account limits. Local checks remain available. |
| Review fails | Check CLI login, model access and the reported error; local rule checks remain available |
| No automatic model review | Expected: use Deep review when you want model assistance |
| Missing-file warning seems wrong | Check the open workspace; the filename index is capped at 20,000 files and excludes common generated directories |
| Terminal command fails | Check the path setting points to the full path of a CLI executable; use clipboard mode for other integrations |
| No study log | Enable logging, then Send; opening the panel or using Copy creates no event |

Stale quick feedback is dimmed. A deep review, its questions and the improved prompt stay usable while you edit; a note says the draft changed since. Starting a new task leaves them behind.

## Continuing Claude conversations for the experiment

Use one Preflight task and its Claude terminal for each experiment task. Wait for Claude's current turn to finish and leave its input empty before sending a follow-up. Multiline text is submitted as one bracketed paste. A task in another workspace, another participant ID or a changed CLI path gets a separate terminal. Preflight does not adopt arbitrary Claude chats. Do not use `/clear` or `/resume` inside the managed terminal: start New Task or close the terminal to establish a new tracked conversation.

Each send retains its own send ID, exact prompt and Preflight usage. `send.agentUsageScope` is `session` for Claude terminal sends. Agent counters have one accounting owner per session and `usageScope: "session"`; join all follow-up sends by `sessionId`. They include direct terminal interactions as well as Preflight follow-ups. Close the task terminal after the task to capture the complete session total. Per-prompt execution costs are not inferred. If logging is enabled partway through a conversation, the session total includes earlier turns too. Clipboard sends have no automatic execution accounting.
