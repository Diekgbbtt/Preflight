# Current architecture

This describes the active panel and the control-plane foundation merged through PRs #51 and #52. The remaining integration follows [issue #28](https://github.com/Diekgbbtt/Preflight/issues/28). The Claude Code hook is a legacy MVP and is not part of the current product.

## Packages and boundaries

| Location | Responsibility |
|---|---|
| `core/src/analyze.ts`, `patterns.ts`, `types.ts` | Pure synchronous analysis, regexes, rule-tier scoring (ADR 0005 re-anchors the rule tier from four dimensions to the layered rubric), findings and clarification questions |
| `core/src/learned/` | Self-contained WordPiece tokenizer, quantized MiniLM forward pass, part splitter, 49 shallow heads and draft labeller (ADR 0010); zero external runtime dependencies |
| `extension/src/learned/` | Lazy local learned-tier worker client and worker over the pinned assets in `assets/learned-tier/`; no network call |
| `core/src/review.ts` | Review prompts, `ModelRunner` contract, JSON extraction and review parsing |
| `core/src/claudeCli.ts` | Node child-process adapter and CLI usage parsing |
| `extension/src/extension.ts` | VS Code activation, commands, global storage and service wiring |
| `extension/src/panel.ts` | Task container, draft state, rule calls, timers, model reviews, send confirmation and study events |
| `extension/media/panel.js`, `panel.css` | Plain JavaScript webview, highlights, feedback and saved webview text |
| `extension/src/workspace.ts` | File-name index, git recent files and short project notes |
| `extension/src/send.ts`, `studyLog.ts` | Terminal/clipboard handoff and optional JSONL storage |
| `hook/src/hook.ts` | Legacy Claude Code submission hook, MVP only |

`core` has no VS Code imports. Its CLI adapter does use Node I/O; only the rule analysis itself is pure. `core` exports TypeScript sources consumed by the extension bundle and the legacy hook bundle rather than a separate compiled library.

## Review flow

The webview posts input to `PromptPanel`. The host calls `analyze` with workspace path lookup, returns analysis, aborts the prior quick request and resets the pause timer. Quick and deep requests call the model through an injected `ModelRunner`; the panel binds the configured provider to this runner. The quick path scores through the layered rubric; the deep path assembles context sources, instruction files and prior Q&A before the call. The CLI receives the request through stdin and runs without a shell, with a 120-second timeout and a 10 MiB output buffer.

The workspace index scans filenames, lowercases them and supports suffix matching. It is not a code-content or symbol index. Git status and the last five commits supply up to eight recent names. The first workspace folder supplies the terminal/review working directory, while VS Code file search can span workspace folders. These approximations can produce ambiguous path results.

Quick requests are cancelled on edits; deep requests are cancelled when another deep request starts, but not on an edit. The webview compares returned draft text with current text to dim stale results. The host stores the latest improved prompt without a draft revision guard. Each enhancement session lives in a task (#92): the task store holds the draft snapshots, the opening-draft title and the recorded rewrites; a send leaves the task intact, a reload lands on an ephemeral placeholder task, and the panel's Tasks drop-down resumes a past task with its draft, Q&A, reviews and rewrite.

## Send and legacy hook

Send re-analyzes the trimmed draft, optionally confirms, then either copies it or opens a fresh terminal and sends a shell command. This terminal path differs from the shell-free review adapter. A successful handoff is not an agent completion signal. A study-log write follows handoff, then draft counters reset.

The legacy hook, an MVP that is not part of the current product, reads one JSON object from stdin (`prompt`, optional `cwd`). It checks path existence only for non-absolute references containing `/`; bare filenames are accepted. When clarification is needed it emits a JSON block decision and reason. Malformed input and other errors fail open. The feedback includes the submitted prompt, so detected secrets can also be echoed in hook output.

## Scores and contracts

The rule tier currently scores Target, Action, Scope and Done, up to 25 points each; ADR 0005 retires that four-dimension tier and re-anchors the rule tier to the layered rubric. The model rubric (quick lane, rubric v3) is layered: six details (systemContext, taskContext, functional, nonFunctional, target, consequents) score 0-20 each from their leaf attribute counts, three tops (context, changeReq, successCriterions) band over the subtree unions, and the weighted collective score scales them 25/50/25 to 0-100. The parser cross-checks each top against its count-derived band: one step of drift is flagged, more is rejected. Non-trivial levels are clear at 80+, needs-work at 55–79, and vague below 55. The clarification threshold and exceptions are separate from these display levels; see [usage](USAGE.md). Model verdicts are separate from rule scores.

The versioned schema in `core/src/schema.ts` defines the quick review, deep review and improved-prompt contracts. Reply parsing tolerates JSON fences and surrounding text. The panel displays rule scores, layered quick scores, deep review issues and questions, and the improved prompt; the legacy review path was removed (#113).

## Merged control-plane foundation

- `core/src/model.ts` resolves provider/model/effort profiles. The panel uses the resolved profile to select the Claude or Codex adapter. Codex uses structured output for model reviews and rewriting. CLI timeout metadata is retained for classification and retry.
- `core/src/context.ts` assembles bounded context with a manifest and injected redaction. Prompt-file resolution checks canonical workspace and target paths, including symlinks, before permitting reads.
- `extension/src/privacy.ts` defines consent, inclusion policy and secret redaction. Activation prompts for consent; consumers must use the consent-adjusted policy.
- `extension/src/repository.ts` implements JSONL persistence. Activation creates repositories and a Clear History command; the panel persists tasks and send records through them.
- Language/code tools support VS Code providers and bundled ripgrep fallback. Session modules discover and parse bounded Claude and Codex transcript slices.

These context, persistence and session components power the deep review flow in the panel: context sources, instruction loading, stored reviews and questions, and the feedback service. The quick path still uses the lighter request with rule notes and workspace notes. See [the authoritative lane handoff](handoff/lane-1.md) for the implemented contracts and integration seams.
