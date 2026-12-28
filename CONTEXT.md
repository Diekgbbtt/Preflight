# Prompt Preflight

Preflight gives feedback on coding-agent prompts before they are sent.
Preflight assumes that the user has a clear intent and goal.
It checks and improves the prompt; it does not discover the goal.
This is the glossary for the whole repository.
The vocabulary below is used verbatim in code, tests, docs, and tickets.
Formulas, algorithms and data contracts live in `docs/DESIGN.md`.

## Language

### Rules and review

**Rule check**:
The local deterministic `analyzeRules()` pass that returns findings and questions for the send gate.
It makes no model call and produces no score.
The legacy `analyze()` path keeps the four-dimension Target, Action, Scope and Done score for the hook.
The accepted ADR 0005 layered-rule migration is not implemented.
_Avoid_: rule score, pre-score, tier 1 score

**Rubric axes**:
The three tops of the layered rubric (v3): context, change request (key `changeReq`), success criterions (key `successCriterions`).
Each top is 0-20 in steps of 5, and the weighted collective score scales them 25/50/25 to 0-100.
_Avoid_: action (the retired second axis), done (the retired fifth name), four dimensions, five axes (the rubric is layered)

**Rubric detail**:
A middle-layer scored part of the layered rubric: systemContext, taskContext, functional, nonFunctional, target, consequents.
Each detail is 0-20 in steps of 5, banded from its leaf count; target retired as a top axis into the target detail.
_Avoid_: middle axis (the v3h research name), sub-axis

**Leaf attribute**:
A countable attribute label under one detail; the reviewer judges presence with synonyms included, and one sentence counts once by its dominant reading.
The labels live as static enum arrays in the rubric module and render into the prompts.
_Avoid_: anchor (reserved for the band numbers), enum value

**Weighted collective score**:
The 0-100 total of the layered rubric: round-half-up of (context + 2 x changeReq + successCriterions) x 1.25, exactly the 25/50/25 top weights.
Levels stay clear at 80+, needs-work at 55-79, vague below.
_Avoid_: weighted sum (it is one formula), collective score

**Cross-check**:
The structured verifier comparing each reported top with the band derived from the reply's own attribute labels.
Exactly one step of drift is flagged; more than one step rejects the reply and yields no score.
_Avoid_: rationale check (the model emits labels, not justifications)

**Success criteria**:
The draft states the expected behaviour, an end state, or a check that proves the task is done.
The learned tier and the model rubric score it as the `successCriterions` top on the layered rubric.
The legacy rule path uses `done` for the same idea.
_Avoid_: done when, done condition, end conditions, fourth rule dimension

**Quick review**:
The local learned-tier evaluation of the draft after a typing pause; the only producer of the quick score.
It runs after 4 initial words and a 3-word delta, with a 1,200 ms debounce, and keeps the previous review while a new draft is pending.
The optional send gate can run it immediately for a stale or missing score.
A worker failure clears the score; there is no rule-tier fallback.
_Avoid_: fast review, tier 2 score

**Deep review**:
The on-request model review that never scores and returns issues, questions, assumptions and `ready`.
It receives the draft, context, recorded Q&A, the fresh quick score and the ranked missing-leaf attributes.
The prompt decision order uses the ranked queue and asks qualitative sufficiency questions sequentially up to three per review.
What the model could and could not see is the session context, not part of the review.
_Avoid_: deep analysis, context gaps

**Missing-leaf attribute**:
One ranked entry `{ detail, leaf, sentences[] }` from the quick score that deep review receives in rank order.
Empty sentence lists stay in the queue.
_Avoid_: missing leaf gap, weak dimension

**Session context**:
The deep review's view of what the model could and could not see: one row per context source that was used, cut, or left out for a stated reason. A source with nothing to show and nothing to say is not listed (ADR 0004).
_Avoid_: breakdown, manifest view

**Editor diagnostics**:
The messages the editor reports for the referenced files: errors, warnings, infos and hints, collected at review time. It is never asked when the draft references no file.
_Avoid_: editor problems (the old name), problems

**Git working directory**:
The changes git reports for the workspace folder (`git diff HEAD`); one deep review source.
_Avoid_: uncommitted changes (the old name), diff

**Improved prompt**:
The separate rewrite action with one single responsibility: improve the prompt from the recorded answers and the model's prompt-engineering knowledge, in light labeled sections (Context:, Change:, Success criterions:).
It omits what the answers and the project documents do not supply, and never invents a fact; clarification stays the deep review's job.
_Avoid_: rewrite, fixed prompt, placeholder prompt (the rewrite carries no [placeholders])

### Context and privacy

**Task**:
One enhancement session a user controls: the draft, its Q&A history, its deep reviews, and its improved prompts. The task is a first-class unit of work with its own id; the draft and its deep-feedback session are child constructs inside it.
_Avoid_: session (already the agent session), chat, project

**Placeholder task**:
The ephemeral anonymous empty task the panel lands on after a reload or a fresh open. Typing initializes it; resuming another task discards it, including text typed into it below the initialization threshold.
_Avoid_: active task, current session

**Task catalog**:
The panel drop-down listing the workspace's tasks, newest first, titled after each opening draft. Renaming a task in place never reorders the catalog.
_Avoid_: history, session list

**Task title**:
The displayed key of a task: the catalog entry and the panel label. It starts as the opening draft cut to at most 15 characters after a whole word, ending with "…", and can be renamed in place from a box prefilled with the current key; the task's persisted id never changes.
_Avoid_: task key (ambiguous with the task id), task name

**Opening draft**:
The draft a task was opened with; its first words, at most 15 characters with "…", title the task.
_Avoid_: initial prompt

**Include policy**:
The `IncludePolicy` record that decides which code may enter a model call: the effective `includeCode` value plus the explicitly referenced prompt files.
_Avoid_: privacy settings, filter config

**prompt-files**:
The include mode in which only files the draft referenced with `@` may be sent.
_Avoid_: active-file (legacy value that reads as prompt-files)

**Mention**:
An `@path` token in a draft that names a file.
Preflight resolves mentions itself through the prompt-files policy; the Claude CLI has its own mention parser that must never see an unneutralized mention.
_Avoid_: file reference (the resolved file is a "prompt file")

**Excluded file**:
A file the exclusion list or the workspace boundary rejects; an excluded file is never opened.
_Avoid_: forbidden file, blocked file

**Neutralization**:
Inserting a zero-width space after every `@` in the stdin payload so the CLI mention parser finds no mention.
It applies to the payload bytes only; the draft, the request object, and the prompt hash stay unchanged.
_Avoid_: escaping, sanitization (reserved for redaction's old name)

**Spawn directory**:
The fresh empty temporary directory the Claude CLI runs in for one model call.
It replaces the workspace root as the CLI cwd, so relative mentions resolve to nothing and the model never learns the workspace path.
_Avoid_: working directory (ambiguous with the workspace)

**Policy-hidden result**:
A result the include policy rejected at the code-tools seam; a policy-hidden result never falls back.
_Avoid_: filtered-out result, dropped result (reserved for the count)

**Redaction**:
The replacement of every secret match with `[redacted]` before text leaves the machine.
_Avoid_: masking, sanitization

**Live privacy check**:
The manual live check (`npm run live:privacy`) that sends probe drafts to the real Claude CLI and expects `NONE`, guarding the privacy boundary against a CLI parser change.
_Avoid_: smoke test, e2e test (the e2e tier never calls the real CLI)

### Recorded answers

**Recorded answer**:
A question's newest answer or skip: a later event with the same id in questions.jsonl. It feeds the Q&A context of the next deep review or rewrite.
_Avoid_: chosen answer, saved answer

**Q&A history**:
The panel's "Q&A so far" list: every recorded answer of the task's draft, oldest first, with an amend pen and a delete cross on hover.
_Avoid_: session qa, answer list

**Amend**:
The user action that replaces a recorded answer with a new one. The history entry reopens the question with the old answer prefilled and its own Submit; the newest choice is the only authoritative one, and the model sees it with the amendment note. Nothing runs automatically after it.
_Avoid_: edit answer, overwrite

**Delete answer**:
The user action that removes a recorded answer. The question becomes open again and leaves the Q&A context, so the next review may re-ask it. Nothing runs automatically after it.
_Avoid_: unanswer, clear answer

**Amendment note**:
The fixed sentence appended to an amended answer in the Q&A context. It names the amendment of the earlier choice and the authority of the newest one.
_Avoid_: correction note, verbatim

### Code tools

**Code tools**:
The read-only agent tool layer (`createCodeTools`) over LSP types with a text-search fallback.
_Avoid_: codebase tools (reserved for the exported interface name `CodebaseTools`), agent API

**Code-tools seam**:
The seam where the pure tool layer enforces policy, caps, timeouts, cancellation, and fallback decisions, reached through ports only.
_Avoid_: tool boundary, adapter seam

**Language protocol**:
The `LanguageProtocol` port the VS Code adapter implements for the LSP-backed tools.
_Avoid_: LSP wrapper, language API

**Text-search port**:
The `TextSearchPort` the adapter binds to the bundled `rg`; it receives a plain search scope and returns matches.
_Avoid_: rg wrapper, search API

**Allowed path set**:
The workspace-relative paths the include policy permits the search to open; under `prompt-files` this is exactly the referenced prompt files, and an empty set means nothing may be searched.
_Avoid_: whitelist, allowed files

**Text-search fallback**:
The switch to text search when an LSP-backed tool returns no data and a query exists; every fallback site routes through one shared path.
_Avoid_: rg fallback (per-tool wording)

**Never-open rule**:
The rule from ticket #36 that an excluded file is never opened; the search honors it in every include mode: policy-scoped paths under `prompt-files`, and policy-derived `rg` exclusions under `workspace`.
_Avoid_: never-read rule

### Result envelope

**Fail-soft result**:
A tool result that reports its outcome instead of throwing, via `emptyResult(reason, dropped)`.
_Avoid_: safe result, degraded result

**Empty result**:
A fail-soft result with no items and an `omittedReason` of `empty`, `excluded`, `unsupported`, or `error`.
_Avoid_: null result, zero result

**Omit reason**:
The `omittedReason` discriminant stating why a tool returned no items.
_Avoid_: error reason, empty reason

**Dropped count**:
The number of items the port or provider returned that the policy rejected.
_Avoid_: filtered count, hidden count

**Truncated flag**:
The flag that is true when allowed items exist beyond the cap.
_Avoid_: clipped flag, cut flag

**Caps**:
The per-tool item ceilings in `CODE_TOOL_CAPS`.
_Avoid_: limits, budgets

**Provenance**:
The facts kept with a result or fragment: source id, fallback kind, dropped and truncated counts.
_Avoid_: metadata, origin

**Canonical order**:
The deterministic (path, line, character) order tool results are sorted into before capping.
_Avoid_: sorted order, natural order

**Fallback kind**:
The discriminant `text-search` marking a result that switched to text search.
_Avoid_: fallback marker, fallback flag
