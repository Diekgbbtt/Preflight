# Claude Send session reuse

Prepared 2026-12-08 on `fix/claude-session-reuse`, based on main `e033cd8`.

Claude terminal sends select one live Preflight-owned terminal by workspace, task draft ID, configured CLI and participant label. The launch metadata carries the draft/session identity, allowing a restored terminal to be found without guessing from chat recency. Follow-ups send one bracketed paste and Enter to that process. New Task, changed workspace/participant/CLI or terminal exit creates a fresh conversation. A terminal closing during the asynchronous accounting write rejects the handoff rather than sending into a shell or another chat. Codex and clipboard behavior are unchanged.

Keep the Claude input empty and wait for its current turn to finish before a follow-up. Do not change sessions with `/clear` or `/resume` inside the managed terminal; use New Task or close the terminal instead. Pasted terminal control characters are rejected on the follow-up path.

## Experiment accounting

Every send still has its own ID, exact prompt and Preflight usage. All sends in a Claude conversation share `sessionId` and `agentUsageScope: "session"`. AgentUsageRecovery keeps one job owner per session, linked to its first tracked send, so it never writes the same cumulative total for every follow-up. Usage events carry `usageScope: "session"`; join sends by session ID and take the latest available session observation, preferring complete observations. Never multiply the session total by the number of sends or sum cumulative snapshots. Closing the terminal finalizes that conversation's usage. Follow-ups cancelled before handoff do not cancel the owner job. Recovery/import preserves this rule across restarts.

These are session totals, including direct terminal interactions and any earlier turns before logging was enabled. They are not exact per-prompt execution costs. Preflight review costs remain per send. Existing one-send/one-session data remains readable without rewriting historical logs.

## Verification

- Typecheck, 939 unit tests and extension/hook builds passed.
- 72 headless-browser webview checks passed.
- 22 real VS Code extension-host scenarios passed. The added scenario launches a persistent fake CLI in a real terminal and verifies the same PID/session receives both prompts, including multiline text. It verifies new-task separation and terminal-close reset.
- VS Code converts input LF to CR; the real-terminal test models that transport conversion. Bracketed paste keeps those line breaks in one prompt.
- Live Claude Code 2.1.339 / Haiku 5.5 continuity check passed with tools disabled: first turn remembered a test word; a multiline bracketed-paste follow-up asked for it without repeating it; Claude returned the correct word in the same conversation. The CLI was then exited normally. Two short live model turns were used.
- VSIX packaging succeeded. No extension installation was performed.

## Delivery scope

The changes are isolated in `/Users/user1/git/Masters/Preflight-session-reuse`. The separate README/package changes and workspace settings in the original checkout were left untouched and are not included in this branch.

The inspected VS Code profile has Preflight 0.1.0 installed, without a recorded Git SHA. Its deployed source revision is therefore unknown. Rebuild/install the complete latest main after merging, including all intervening main changes, rather than copying only send.ts. Use a clean main worktree and `code --install-extension extension/prompt-preflight-0.1.0.vsix --force`; reload the window and verify first send plus a follow-up stays in one terminal, New Task creates another, and closing a terminal resets its conversation. Keep the main SHA and artifact hash with the experiment record.
