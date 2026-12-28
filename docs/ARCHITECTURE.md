# Current architecture

This describes the active panel and control-plane foundation.
The formulas, algorithms and data contracts live in [DESIGN.md](DESIGN.md).
The low-level diagrams live in [LLD.md](LLD.md).
The Claude Code hook is a legacy MVP and is not part of the current product.
The remaining integration notes follow [issue #28](https://github.com/Diekgbbtt/Preflight/issues/28).

## Packages and boundaries

| Location | Responsibility |
|---|---|
| `core/src/analyze.ts`, `patterns.ts`, `types.ts` | Pure synchronous local rule checks, regexes, findings and questions. `analyzeRules()` drops the legacy four-dimension score for the panel send gate. The legacy `analyze()` path keeps Target, Action, Scope and Done scoring for the hook. The accepted ADR 0005 layered-rule migration is not implemented. |
| `core/src/rubric.ts` | Layered rubric data: three tops, six details, 40 leaf attributes, band rules, count cross-check and weighted formula |
| `core/src/learned/` | Self-contained WordPiece tokenizer, quantized MiniLM forward pass, part splitter, 49 shallow heads, draft labeller and missing-leaf ranking (ADR 0010); zero external runtime dependencies |
| `extension/src/learned/` | Lazy local learned-tier worker client and worker over the pinned assets in `assets/learned-tier/`; no network call |
| `core/src/deepPrompt.ts`, `deepFeedback.ts` | Deep-review prompt assembly, context bundle integration, Q&A loop and persisted review contract |
| `core/src/review.ts` | Review prompts, `ModelRunner` contract, JSON extraction, review parsing and the separate improve-prompt request |
| `core/src/claudeCli.ts` | Node child-process adapter and CLI usage parsing |
| `extension/src/extension.ts` | VS Code activation, commands, global storage and service wiring |
| `extension/src/panel.ts` | Task container, draft state, local rule calls, quick worker calls, timers, deep review, improve prompt, send confirmation and study events |
| `extension/media/panel.js`, `panel.css` | Plain JavaScript webview, score display, feedback and saved webview text |
| `extension/src/workspace.ts` | File-name index, git recent files and short project notes |
| `extension/src/send.ts`, `studyLog.ts` | Terminal/clipboard handoff and optional JSONL storage |
| `hook/src/hook.ts` | Legacy Claude Code submission hook, MVP only |

`core` has no VS Code imports.
Its CLI adapter does use Node I/O.
Only the rule analysis and learned-tier engine are pure.
`core` exports TypeScript sources consumed by the extension bundle and the legacy hook bundle rather than a separate compiled library.

## Review flow

The webview posts input to `PromptPanel`.
The host runs `analyzeRules` with workspace path lookup and resets the quick timer.
The panel starts a local quick run after 4 initial words, or after a 3-word change, with a 1,200 ms debounce.
Quick scoring runs in the local learned-tier worker through `LearnedTierClient`.
It makes no model call and sends no draft to a model provider.
The panel discards a response when the draft text or prompt hash has changed.
A worker failure clears the quick score and shows `Quick score · Unavailable`; there is no rule-tier fallback.
Deep review and improve prompt call the configured model through the CLI provider adapter.
Deep review assembles context sources, instruction files and prior Q&A, then sends the fresh quick score and ranked missing-leaf attributes.
The CLI receives the request through stdin and runs without a shell, with a 120-second timeout and a 10 MiB output buffer.

The workspace index scans filenames, lowercases them and supports suffix matching.
It is not a code-content or symbol index.
Git status and the last five commits supply up to eight recent names.
The first workspace folder supplies the terminal/review working directory, while VS Code file search can span workspace folders.
These approximations can produce ambiguous path results.

Quick responses are superseded or discarded on edits.
Deep requests are cancelled when another deep request starts, but not on an edit.
Deep review, its questions and the improved prompt stay usable while the draft changes.
Each enhancement session lives in a task (#92).
The task store holds the draft snapshots, the opening-draft title and the recorded rewrites.
A send leaves the task intact.
A reload lands on an ephemeral placeholder task.
The panel's Tasks drop-down resumes a past task with its draft, Q&A, reviews and rewrite.

## Send and legacy hook

Send calls `analyzeRules` on the trimmed draft, optionally confirms through the gate policy, then either copies the prompt or starts the configured CLI in a terminal.
The terminal path launches the CLI directly and uses bracketed paste for follow-ups.
A successful handoff is not an agent completion signal.
A study-log write follows handoff, then draft counters reset.

The legacy hook reads one JSON object from stdin (`prompt`, optional `cwd`).
It checks path existence only for non-absolute references containing `/`; bare filenames are accepted.
When clarification is needed it emits a JSON block decision and reason.
Malformed input and other errors fail open.
The feedback includes the submitted prompt, so detected secrets can also be echoed in hook output.
The legacy hook uses the `analyze` rule path and is not part of the current product.

## Scores and contracts

The quick score comes only from the local learned tier.
The layered rubric has three tops (`context`, `changeReq`, `successCriterions`), six details (`systemContext`, `taskContext`, `functional`, `nonFunctional`, `target`, `consequents`) and 40 leaf attributes.
Top and detail scores are 0, 5, 10, 15 or 20 and derive from leaf counts or rules over leaf sets.
The weighted total scales the tops 25/50/25 to 0-100 with `round_half_up((context + 2 * changeReq + successCriterions) * 1.25)`.
Levels are `clear` at 80+, `needs-work` at 55-79 and `vague` below 55.
The model quick reply parser keeps the count cross-check: one step of drift is flagged, more is rejected.
The local learned tier derives labels, details and tops directly.
The full formulas and training details are in [DESIGN.md](DESIGN.md).

The rule tier is `analyzeRules()`.
It returns local findings and questions for the send gate and makes no model call.
The legacy `analyze()` path keeps the four-dimension Target, Action, Scope and Done score for the legacy hook.
The extension does not display the legacy rule score.
The accepted ADR 0005 decision to re-anchor the rule tier to the layered rubric is not implemented in the current code.

The versioned schema in `core/src/schema.ts` defines the quick review, deep review and improved-prompt contracts.
Reply parsing tolerates JSON fences and surrounding text.
The panel displays the layered quick score, deep review issues and questions, and the improved prompt.
The legacy review path was removed (#113).

## Merged control-plane foundation

- `core/src/model.ts` resolves provider/model/effort profiles.
  The panel uses the resolved profile to select the Claude or Codex adapter.
  Codex uses structured output for model reviews and rewriting.
  CLI timeout metadata is retained for classification and retry.
- `core/src/context.ts` assembles bounded context with a manifest and injected redaction.
  Prompt-file resolution checks canonical workspace and target paths, including symlinks, before permitting reads.
- `extension/src/privacy.ts` defines consent, inclusion policy and secret redaction.
  Activation prompts for consent; consumers must use the consent-adjusted policy.
- `extension/src/repository.ts` implements JSONL persistence.
  Activation creates repositories and a Clear History command.
  The panel persists tasks and send records through them.
- Language/code tools support VS Code providers and bundled ripgrep fallback.
  Session modules discover and parse bounded Claude and Codex transcript slices.

These context, persistence and session components power the deep review flow in the panel.
The quick path uses the local learned-tier worker and no model request.
See [DESIGN.md](DESIGN.md) for the active formulas, algorithms and data contracts.
The [lane-1 handoff](handoff/lane-1.md) records the earlier implementation history.
