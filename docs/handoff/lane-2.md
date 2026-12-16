# Lane 2 handoff ledger (deep feedback)

This ledger holds the lane 2 contracts for consumers in lanes 1, 3 and 4, and for the panel work that follows #55. Every contract has a version and a change log. A change to a contract adds a change-log row here, in the same PR.

Lane 2 tickets (#28): #46, #13, #48, #18, #15, #47, #16.

## Status

**Merged into `main` on 2026-12-03** as `e0d84f7`, in one asynchronous merge of the GitHub stack #81: #58, #59, #60, #64, #65, #66, #70, #71, #72, #73. On `main`: 760 tests, `npm run e2e` 14/14, `npm run e2e:webview` 43/43.

| Ticket | PR | State | Open |
|---|---|---|---|
| #46 deep contract | #58, #70 | Merged; #46 closed (panel restore landed with #80) | – |
| #13 deep prompt | #59 | Merged; #13 closed | – |
| #48 instruction files | #60 | Merged; #48 closed | – |
| #15 questions | #64, #72 | Merged; #15 closed | – |
| #47 deep review view | #65, #71 | Merged; #47 closed | – |
| Lane 2 ledger | #66 | Merged | – |
| #16 grounded options | #73 | Merged | #16 stays open: JSON field or a real tool call, asked on the ticket |
| #18 codebase access (decision) | #57 | Closed without merging (2026-12-01); its evaluation artifacts stay on `lane-2/18-code-access`. #18 closed 2026-12-05 | – |
| #18 re-run with `deep-v2` | #62 | Closed without merging (2026-12-05), like #57; artifacts stay on `lane-2/18-recheck` | – |
| #16 evaluation and decision (reading B) | #63 | Open, base `lane-2/18-recheck` | Merge or keep on the branch, asked on #63 |
| #89 Submit only saves, Improve rewrites | #96 | Merged 2026-12-06 (`318c129`) | – |
| #88 few-shot examples for the rewrite | #105 | Merged 2026-12-07 (`38cb496`) | – |
| #91 fold context gaps into assumptions | #109 (replaces the closed #107) | Merged 2026-12-07 (`97cab5f`); #91 closed | – |
| Task titles end with "…" | #111 | Merged 2026-12-07 (`e033cd8`) | – |
| #99 deep review stays usable while the draft is edited | #110 | Merged into `lane-2/91-fold-context-gaps` after #109 had merged it; on `main` with #117 (`325dce4`) | – |
| #106 hide the temp spawn folder from replies | #112 | Same as #110; on `main` with #117 (`325dce4`) | – |
| #113 remove the legacy deep path | #114 | Same as #110; on `main` with #117 (`325dce4`) | – |
| #86 stable typing (lane 3 ticket, done here) | #115 | Same as #110; on `main` with #117 (`325dce4`) | – |
| #98 amend or delete recorded answers (Diego) | #120 | Merged 2026-12-08 (`cae9d45`) | – |
| #119 session context sections (Diego) | none, pushed to `main` | Done 2026-12-08 (`4710c48`, `2bcd9c7`); ADR 0004 | – |

The merged branches were deleted. `lane-2/48-instruction-files` and `lane-2/panel-questions` were recreated, because deleting them closed #62 and #80; both PRs were reopened with base `main`.

**#43 landed with #80** (2026-12-04; #75 was closed as a duplicate). The lane 2 panel messages are typed in `extension/src/protocol.ts`, and a draft restore loads the last deep review again (`loadDeepSession`). #83 repaired `panel.test.ts` after that merge; CI on `main` is green (825 tests).

## Contracts

### C1 `deepFeedback` (#46): v2

File: `core/src/deepFeedback.ts`. No VS Code imports.

Entry point for the panel: `FeedbackService.deep(input, deps without clock, signal?)` in `core/src/quick.ts` (#70). It adds the service's clock and returns the same `DeepFeedbackResult`.

```ts
deepFeedback(input: DeepFeedbackInput, deps: DeepFeedbackDeps, signal?): Promise<DeepFeedbackResult>
DeepFeedbackInput = { draftId; draft; folders: string[] /* folder URIs */; sessionId? /* agent session */ }
DeepFeedbackDeps  = { provider; model; clock; ids; reviews: Repository<DeepReviewRecord>; questions: Repository<Question>;
                      sources(draft): ContextSource[] | Promise<…>; redact; estimateTokens?;
                      instructions?: InstructionLoader; instructionConfig?: InstructionLoaderConfig;
                      grounding?: GroundingSource /* #73: lookup(terms) → { files; definitions } */ }
DeepFeedbackResult = { ok: true; reviewId; review: DeepReviewRecord } | { ok: false; error: FeedbackError }
loadDeepSession(draftId, { reviews, questions }) → { latest: Event<DeepReviewRecord> | null; questions: Event<Question>[] }
qaFrom(questions) → Array<{ question; answer }>
```

**One round:**

1. An empty or whitespace-only draft makes no model call. It stores a review with one question (`EMPTY_DRAFT_QUESTION`).
2. Load instructions only when `provider.capabilities.supportsInstructionFiles`, a loader is set, and `instructionConfig.shareCode` is true.
   - Unsupported: one manifest entry `instructions`, left out as `unsupported`, with `details.providerLoads` (C5 shows `PROVIDER_LOADS_FACT`).
   - Not shared: one manifest entry `instructions`, left out as `excluded`.
3. Run `assemble` with `{ draft, qa: qaFrom(questions) }` and the instruction files as `extraEntries`.
4. Run `exceedsBudget` / `exceedsContext`. On failure, return `context-too-large` without a model call.
5. Call `buildDeepPrompt`, then `provider.complete` once.
6. Run `restoreMentions` on the reply. A reply without `issues` and `questions` arrays is `invalid-response`.
7. Run `parseDeepReview`. Since #91 there is no `contextGaps` list: access facts live only in the manifest, which C5 shows as the session context.
8. Append to `reviews.jsonl` (envelope id = `reviewId`), and one event per question to `questions.jsonl`.

**`DeepReviewRecord`** = `DeepReview` (lane 1 v2: no score, no `improvedPrompt`) plus:

- `draftId`;
- `promptHash` (`hashPrompt(draft)`, C5);
- `sessionId?` (the agent session, as in `SendRecord`);
- `contextManifest`;
- `sessionSlice?`: `{ content, tokens, truncated }`, the redacted slice text the model saw. `SessionSlice` itself is an extension type.

**A feedback session is one draft:** everything is keyed by `draftId`. `sessionId` keeps its #35 meaning (the agent session).

**Shared plain wording**, used by C5:

- `sourceName(id)`;
- `OMIT_REASONS`;
- `promptFileFacts(details)`.

### C2 `buildDeepPrompt` (#13): `deep-v4`

File: `core/src/deepPrompt.ts`. Pure.

```ts
buildDeepPrompt({ bundle }: DeepFeedbackRequest, instructionText = "") → { system; user; promptVersion /* DEEP_PROMPT_VERSION = "deep-v4" */ }
neutralizeMentions(text) / restoreMentions(text)
```

- **System order:**
  1. Role;
  2. Silent checks and limits (at most 3 issues, at most 3 questions with at most 3 options, at most 5 assumptions; "never fill a limit");
  3. `RUBRIC_TEXT`;
  4. Instruction block, only when non-empty;
  5. `DEEP_REPLY_SCHEMA` (no `contextGaps` since #91);
  6. Rules and edge cases;
  7. Three examples.
- **User order:** `<manifest>`, `<workspace>`, `<session>`, `<qa>`, `<draft>`. Empty sections are left out.
- **#56 safeguard:** a zero-width space after every `@` in the instruction text (system prompt). The user message stays raw: the CLI adapter on main neutralizes stdin itself. `restoreMentions` removes one or more zero-width spaces after `@` in the reply.
- **Spawn folder (#106):** since `deep-v4` one rule says never to mention the working directory or a path that is not in the material. The rule only lowers the rate; the guarantee is the adapter scrub (Change log, Lane 1 adapter).
- **Version guard:** `core/test/deepPrompt.test.ts` stores a hash of the system text per version. Changing the text means bumping `DEEP_PROMPT_VERSION` and adding a hash.
- **The model does not report manifest facts.** Missing, left-out and cut sources come from the code (C1) and show only in the session context. Since `deep-v3` (#91) the former gap kinds go elsewhere: a conflict between instruction files is one assumption naming both files and the one followed (none if the draft names no path); `[redacted]` is an assumption that the agent does not need the value; a placeholder such as `[TODO]` is a question; anything else the user can answer is a question, the rest an assumption.

### C3 Instruction and design files (#48): v1

Port in `core/src/deepFeedback.ts`; implementation in `extension/src/instructionFiles.ts`.

```ts
InstructionLoader.load(folders: string[], draft, config: InstructionLoaderConfig) → InstructionBlock { text; files: InstructionFile[] }
InstructionLoaderConfig = { instructionFileNames: string[]; designFileNames?: string[]; shareCode: boolean }
InstructionFile = { displayPath; relativePath; folder; bytes; tokens; included; truncated; redactions; kind?: "instructions" | "docs" }
createInstructionLoader(overrides?) · readInstructionConfig(shareCode)
```

**Settings:**

- `promptPreflight.context.instructionFileNames`, default `["AGENTS.md", "CLAUDE.md"]`;
- `promptPreflight.context.designFileNames`, default `[]`.

Both take basenames only. Glob characters are rejected.

**Discovery:**

- `findFiles` per folder, so `files.exclude` applies. Folders the privacy policy excludes (`isExcludedPath`: `.git`, `node_modules`, `dist`, `out`, `build`, `.venv`, `venv`, `__pycache__`, `.next`, `target`) are dropped.
- Deduplicated by `realpath`. A symlink pointing outside the folder is rejected.
- `shareCode: false` returns an empty block without touching the disk.

**Block:**

- **Header:** the #48 header with one `displayPath` per line. Control characters in names are escaped.
- **Tags:** `<project-instructions nonce="…" path="…">`, or `<project-docs …>` for design files.
- **Nonce:** one per request. A copy of the nonce inside a file is replaced with `[redacted-nonce]`.
- **Budget:** 2,000 tokens per file and 8,000 in total. Nearest instruction file first, then the other instruction files, then design files.
- **Truncation:** at a line boundary, with `truncated="true"`.

**Manifest ids:** `instructions:<displayPath>` and `docs:<displayPath>`; a single `instructions` entry when none were read (C1, #91). `@` imports inside `CLAUDE.md` are not followed.

**Conflicts:** the block header tells the model to prefer the nearest file and name the conflict and the file followed in assumptions (#91; before: in `contextGaps`).

### C4 Questions and answers (#15): v2

Files: `core/src/questions.ts` and `Question` in `core/src/deepFeedback.ts`.

```ts
Question = { draftId; sessionId?; reviewId; question; why; options /* ≤ 3 */; optionsFrom?: "workspace" /* #73 */; answer?: { text; option?; answeredAt }; skippedAt?; amendedAt? /* #98 */; deletedAt? /* #98 */ }
isOpen · openQuestions · answerEvent(question, input: AnswerInput, nowIso) · parseAnswersMessage(raw, { draftId, open })
isRecorded · recordedQuestions · amendAnswerEvent(question, input, nowIso) · deleteAnswerEvent(question, nowIso) · parseAmendMessage · withAmendmentNote /* #98 */
AnswerInput = { id; text; option? } | { id; skip: true }
```

- **Events:** answering or skipping appends a new event with the **same question id**. The latest event per id wins.
- **Recorded questions (v2, #98):** an answered or skipped question stays closed until the user amends or deletes it. A blank answer counts as no answer.
  - **Amend:** a follow-up event with the same id, the new answer or skip, and `amendedAt`.
  - **Delete:** a follow-up event with the same id, no answer, no skip and `deletedAt`; the question is open again.
- **Q&A for the next round (`qaFrom`):**
  - answered questions with their text;
  - skipped questions as `SKIPPED_ANSWER` ("The user chose not to answer this.");
  - untouched and deleted questions are not sent;
  - an amended answer or skip carries `AMENDMENT_NOTE` ("The user amended an earlier answer to this question. This newest answer replaces the previous one and is the only one that counts.") on its own line.
- **Trust boundary:** `parseAnswersMessage` checks the webview message `{ type: "answers", draftId, answers }`.
  - **All or nothing:** one bad entry rejects the whole message.
  - **Text:** free text wins over an option, and an option alone answers with its own text. Text is at most `MAX_ANSWER_CHARS` (2,000) characters.
  - **Reasons:** short codes, never answer text.
  - **Amend (#98):** `parseAmendMessage` checks one `amendAnswer` message the same way, against the recorded questions only (`unknown-or-open-id` for an open or unknown id).
- **Panel (#72, as updated on #15):** there is no separate `questions` message; open questions arrive in C5's `deepView`.
  - Webview → host: `{ type: "answers", draftId, answers }`. The host checks it against the latest review's questions and refuses a stale review.
  - Host → webview on refusal: `{ type: "answersRejected", draftId, reason }`, with a C4 reason code, `stale` (no review, or the draft was replaced by a new or opened task, also while the session loads; a text edit never makes answers stale, #99) `busy` (a Submit, review or rewrite is running) or `error` (saving failed). Nothing is saved on a refusal. No deep review starts while a Submit saves.
  - On success: one `answerEvent` per answer, then the `deepView` with the answers in the history. **No model call (#89):** the next deep review gets them through `qaFrom`, and an improved prompt from before them is dropped.
  - **Amend and delete (#98):** webview → host `amendOptions` (lazy-load one recorded question's options), `amendAnswer` and `deleteAnswer`; host → webview `amendCard` (the question, its options and the old answer) or `amendRejected` with a C4 reason code. Nothing runs automatically after an amend or a delete.
  - Deep review only reviews. Only the `improve` message ("Improve prompt") rewrites, always with `qaFrom` (every answer and skip of the draft so far).

### C5 Deep review view (#47): v3

File: `core/src/deepView.ts`. Pure.

```ts
deepReviewView({ review, questions, draft, running?, error? }) → DeepView
DeepView = { state: "none" | "running" | "ready" | "stale" | "error"; madeAt?; issues; openQuestions; assumptions;
             qaHistory: QaItem[]; manifest: { rows: ManifestRow[]; totalTokens; budget } | null; actionable; canImprove; error? }
manifestRows(manifest) → ManifestRow[] /* { label; tokens; status: "included" | "cut" | "left out"; reason?; facts } */
```

- **No context gaps (#91):** a stored review that still carries `contextGaps` loads and renders; the view ignores the field. The `instructions` row shows `PROVIDER_LOADS_FACT` when `details.providerLoads` is set.
- **Hidden rows (#119):** a row is shown only when it carries material, a stated omission (`budget`, `excluded`, `unsupported`, `error`), or facts. An empty row (`nothing to include`) with no facts is not listed; ADR 0004.
- **State priority:** `running` > `error` > `none` > `stale` > `ready`. Stale means `promptHash ≠ hashPrompt(currentDraft)`, and a review without a hash counts as stale. Since #99 stale is only information ("the draft changed since"): the webview no longer dims the review.
- **Actions:** `actionable` in `ready` and `stale` (#99): a review belongs to the draft id, not its text. `canImprove` equals `actionable`: every current review, with or without questions (#89; lane 1's `canImprove(review)` was removed).
- **Questions:** `openQuestions` covers the latest review only. `qaHistory` covers every answered or skipped question of the draft, oldest first. An item carries `optionsFrom: "workspace"` when its options are grounded (#73).
- **Errors:** an error has exactly one action, from `feedbackMessage` and `ACTION_LABELS`.
- **No score:** the deep review has none (lane 1 v2). The quick score belongs to lane 3 (#27).
- **Panel messages (#71, `draftId` from #72; typed in `extension/src/protocol.ts` since #80):** host to webview `{ type: "deepView", text, draftId, view: DeepView, usage? }`, where `text` is the draft the review was made for; the webview dims the review when the draft differs. Webview to host `{ type: "feedbackAction", action }` for the error button; the host accepts only actions in `ACTION_LABELS`. The host posts the last `deepView` again on `ready`, until the draft is sent.

### C6 Deep review context (#46 / #18): v1

File: `extension/src/deepContext.ts`. Not wired into the panel yet.

```ts
deepSources(draft, { folders, includeCode /* consented */, notes, sends, sendId?, clock, capabilities, rgPath? }) → ContextSource[]
```

- **Sources:** T0 and T1 from the #18 decision: file-name notes, `@` files, git diff, diagnostics, session slice. No workspace search (T2) and no model tools. Since #119 (ADR 0004) the symbols source is not part of the bundle: the reviewer has no code read capability of its own and the referenced files' content already covers the outline.
- **Order:** `@` references are resolved first, so one list feeds every policy.
- **Shortcuts, marked in the code:**
  - git diff, code tools and the session slice use the first workspace folder;
  - symbols cover the first referenced file.

## Decisions

| Ticket | Decision | Document |
|---|---|---|
| #18 | Preflight selects the code (T0 and T1); no model tools; T2 off until a larger evaluation and #61 | `docs/decisions/deep-feedback-code-access.md` (#57, revised in #62) |
| #16 | Reading B: one agent, no tools; questions in the JSON `questions` field, validated by `parseDeepReview`; grounded options replace the model's options for lookup questions; whether a real tool call is needed is asked on #16 | `docs/decisions/grounded-question-options.md` (#63) |

Evaluation data is under `docs/measurements/code-access-2026-11-24*`, `grounded-options-2026-11-24` and `live-check-{46,13,48}-2026-11-24`. Scripts are in `scripts/`.

## Findings reported to other lanes

| Issue | Lane | Gist | Lane 2 safeguard |
|---|---|---|---|
| #56 | 1 | The Claude CLI reads `@file` mentions in the prompt itself, outside the privacy policy (a `.env` file included). The working directory also reaches the model. Fixed on main (`0bbae69`): the adapter neutralizes stdin and runs the CLI in a temp directory. Closed 2026-11-30 | C2 neutralizes the instruction text in the system prompt, which the adapter does not touch |
| #61 | 1 | The text-search fallback caps before the privacy filter and is not deterministic. Fixed by #68 | C6 passes no query, so it does not reach the fallback. T2 stays off |
| #106 | 1 | The Claude CLI tells the model its working directory even with `--system-prompt`, so a reply could name the temp spawn folder. Side finding: the CLI also attaches the account email to each request; relevant for the study consent text | Both adapters replace the spawn folder in the reply with `[project folder]`; C2 `deep-v4` asks the model not to mention it |
| #82 | 1 | With `claudePath: "claude"`, the CLI is not found when VS Code starts without the shell `PATH` (for example from the Dock); Enhance reports "Install CLI". Proposal: fall back to common install locations | Workaround: an absolute `claudePath` |

## Open

- **#16 transport:** the JSON `questions` field or a real tool call (`ask_user`), asked on the ticket.
- **Project navigation map** (#69): evaluation first.

## Change log

| Date | Contract | From | To | Change |
|---|---|---|---|---|
| 2026-11-24 | C1 `deepFeedback` | none | v1 | Initial (#58) |
| 2026-11-24 | C2 `buildDeepPrompt` | none | deep-v1 | Signature and section order (#58) |
| 2026-11-24 | C2 `buildDeepPrompt` | deep-v1 | deep-v2 | Prompt text, limits, edge cases, examples; empty draft skips the model (#59) |
| 2026-11-24 | C3 instruction files | none | v1 | Loader, settings, `kind`, `shareCode` and the consent gap (#60) |
| 2026-11-26 | C4 questions | none | v1 | Answers, skips, `parseAnswersMessage` (#64) |
| 2026-11-26 | C4 questions | v1 | v1 | `isOpen` treats a blank answer as no answer (#64, `73d9a90`) |
| 2026-11-26 | C1 `deepFeedback` | v1 | v1 | Additive: `DeepReviewRecord.promptHash`; `sourceName`, `OMIT_REASONS`, `promptFileFacts` exported (#65) |
| 2026-11-26 | C5 deep review view | none | v1 | Initial (#65) |
| 2026-11-26 | C6 deep review context | none | v1 | Recorded as a contract (code from #58) |
| 2026-11-28 | C2 `buildDeepPrompt` | deep-v2 | deep-v2 | `user` is no longer neutralized, because the CLI adapter does it on stdin (#56 on main). `restoreMentions` removes one or more zero-width spaces. The CLI still receives one zero-width space, so the version stays (#58, `d36dd91`) |
| 2026-11-28 | C1 `deepFeedback` | v1 | v1 | Additive: `FeedbackService.deep()` in `core/src/quick.ts`, the panel's entry point; it adds the service's clock (#70) |
| 2026-11-28 | C5 deep review view | v1 | v1 | Additive: used by the panel through the `deepView` and `feedbackAction` messages (#71) |
| 2026-11-28 | C4 questions | v1 | v1 | Used by the panel (#72): the `answers` and `answersRejected` messages; the planned `questions` message is dropped in favour of C5's `deepView` |
| 2026-11-28 | C5 deep review view | v1 | v1 | Additive: `deepView` carries `draftId` (#72) |
| 2026-11-28 | C1 `deepFeedback` | v1 | v1 | Additive: optional `grounding` dependency; lookup questions get up to 3 real paths, and the review record keeps the model's options (#73) |
| 2026-11-28 | C4 questions | v1 | v1 | Additive: `Question.optionsFrom: "workspace"` for grounded options (#73) |
| 2026-11-28 | C5 deep review view | v1 | v1 | Additive: `openQuestions` items pass `optionsFrom` through (#73) |
| 2026-12-01 | C4 questions | v1 | v1 | `answersRejected` gains the reason `busy`; the stale check also runs after the session loads; one Submit at a time (#72, lane 3 review) |
| 2026-12-01 | Study log (lane 3) | – | – | The deep review event stores `contextManifestHash: hashManifest(review.contextManifest)` instead of `null` (#71, lane 3 review) |
| 2026-12-03 | C1 `deepFeedback` | v1 | v1 | A review cancelled after the model call is neither grounded nor saved (`cancelled`) (#73, pre-merge review) |
| 2026-12-03 | C3 instruction files | v1 | v1 | Discovery drops every folder `isExcludedPath` excludes, not only `.git` and `node_modules` (#73, pre-merge review) |
| 2026-12-03 | C4 questions | v1 | v1 | `answersRejected` gains `error`; the host always answers a Submit (#73, pre-merge review) |
| 2026-12-03 | Lane 1 adapter | – | – | `createClaudeProvider` takes `cwd` for a relative `claudePath`; `improvePrompt` restores `@` mentions (#73, pre-merge review) |
| 2026-12-05 | C4 questions | v1 | v1 | Submit only saves; only `improve` rewrites, with every answer; an improved prompt older than the answers is dropped (#89, #96) |
| 2026-12-05 | C5 deep review view | v1 | v1 | `canImprove` no longer needs a question; lane 1's `canImprove(review)` and the no-question guard in `improvePrompt` are removed (#89, #96) |
| 2026-12-06 | Lane 1 adapter | – | – | The rewrite prompt carries four few-shot pairs (`IMPROVE_EXAMPLES`); `IMPROVE_PROMPT_VERSION` v1 → v2, its text hash pinned in `core/test/improve.test.ts`; one rule line keeps complete drafts free of placeholders (#88, #105) |
| 2026-12-07 | C1 `deepFeedback` | v1 | v2 | No `contextGaps`: `manifestGaps`, `NO_INSTRUCTION_CONTROL_GAP` and `INSTRUCTIONS_NOT_SHARED_GAP` removed; both instruction facts become an `instructions` manifest entry (#91) |
| 2026-12-07 | C2 `buildDeepPrompt` | deep-v2 | deep-v3 | Reply has no `contextGaps`; conflicts and `[redacted]` become assumptions, placeholders become questions; hash pinned (#91) |
| 2026-12-07 | C3 instruction files | v1 | v1 | The block header asks for conflicts in assumptions instead of `contextGaps` (#91) |
| 2026-12-07 | C5 deep review view | v1 | v2 | `DeepView.contextGaps` removed; old records still render; `instructions` row can carry `PROVIDER_LOADS_FACT` (#91) |
| 2026-12-07 | Lane 1 schema | – | – | `contextGaps` removed from `DeepReview`, `DEEP_REPLY_SCHEMA`, `DEEP_OUTPUT_SCHEMA`, `parseDeepReview`, the legacy deep text and the rewrite request (#91) |
| 2026-12-07 | C4 questions | v1 | v1 | A text edit never rejects answers; `stale` now means no review or a replaced draft (#99) |
| 2026-12-07 | C5 deep review view | v2 | v3 | `actionable` and `canImprove` are true in `stale` too; the webview no longer dims an edited review. The host lets a running deep review or rewrite finish on edits, Improve rewrites the current text, and the improved prompt stays through edits (#99) |
| 2026-12-07 | C2 `buildDeepPrompt` | deep-v3 | deep-v4 | One rule: never mention the working directory or a path that is not in the material; hash `59dd3574d8f9fc06` (#106) |
| 2026-12-07 | Lane 1 adapter | – | – | `createClaudeProvider` and `createCodexProvider` replace the spawn folder (as created, resolved and JSON-escaped) in the reply text with `[project folder]` (`hideSpawnDir`). The rewrite prompt stays v2: the same rule there brought placeholders back on complete drafts (#106) |
| 2026-12-07 | Lane 1 review path | – | – | The legacy deep path is removed: `Review`, `review()`, `parseReview`, `LEGACY_DEEP_REPLY_SCHEMA`, `DEEP_SYSTEM`. `buildReviewRequest(prompt, model, ctx?)` builds only the quick request (#113) |
| 2026-12-08 | C5 deep review view | v3 | v3 | `manifestRows` hides a row that carries nothing and says nothing: not included with the `empty` reason, or included with zero tokens, and no facts; stated omissions and fact rows stay (#119, ADR 0004) |
| 2026-12-08 | C1 `deepFeedback` | v2 | v2 | Display renames in `SOURCE_NAMES`: `git-diff` is "the git working directory", `diagnostics` is "the editor diagnostics"; the `symbols` entry stays for reviews stored before #119 (#119, ADR 0004) |
| 2026-12-08 | C6 deep review context | v1 | v1 | The symbols source leaves the deep review bundle; the reviewer has no code read capability of its own and the referenced files' content covers the outline (#119, ADR 0004) |
| 2026-12-08 | C4 questions | v1 | v2 | A recorded answer can be amended (same id, `amendedAt`) or deleted (same id, `deletedAt`, the question is open again). `qaFrom` drops deleted questions and adds `AMENDMENT_NOTE` to amended ones. New messages `amendOptions`, `amendAnswer`, `deleteAnswer`, `amendCard`, `amendRejected` (#98, #120) |
