# Spec - Make each enhancement session a task with a catalog (#92)

Parent: #25 "Extensive feedback feature area". Ticket: #92. Blocked-by #89: satisfied (PR #96).
Label vocabulary: `enhancement`, `area/deep-feedback`, `ready-for-agent`.

## Problem Statement

A developer drafts a prompt for a coding agent and works on it with the deep feedback loop: reviews, questions, answers, rewrites. That work is anonymous and fragile. A send wipes the working state, so refining after a handoff starts from nothing. Answers recorded for an earlier piece of work keep feeding later reviews, with no way to leave them behind. After a reload the working context is gone unless the draft happens to be the latest stored one, and there is no way back to earlier work at all.

## Solution

Every enhancement session lives in a task the user controls. A task is a first-class unit of work with its own identity: it holds the draft, the Q&A history, the deep reviews, and the improved prompts. The draft and its deep-feedback session remain child constructs inside the task; they keep their own storage and their own identity, and their lifecycle starts and ends within the task's lifecycle.

The panel shows the current task's id: the first 15 characters of the draft it was opened with, deduplicated with a monotonic `#n` suffix when needed. A drop-down catalog in the panel lists the workspace's tasks, newest first. From it the user starts a new task, resumes a past task, or deletes a single task with everything it holds. A send leaves the task as it is. A reload or a fresh open lands on a new empty placeholder task; the user resumes from the catalog rather than auto-restoring.

## User Stories

1. As a developer, I want each enhancement session to live in a task, so that my draft, Q&A, reviews and rewrites stay together as one unit of work.
2. As a developer, I want to start a new task from the panel, so that new work begins with an empty Q&A and inherits nothing from earlier tasks.
3. As a developer, I want a send to leave my task intact, so that I can keep refining the same draft after a handoff.
4. As a developer, I want the panel to show which task I am in, so that I never confuse two pieces of work.
5. As a developer, I want a task to materialize automatically once my draft reaches 15 characters, or when I send or review a shorter draft, so that no real work is ever unreachable.
6. As a developer, I want the task titled after its opening draft, so that the catalog reads like my work, not like a list of ids.
7. As a developer, I want duplicate titles disambiguated with a monotonic suffix, so that catalog entries stay distinct.
8. As a developer, I want a catalog of my workspace's tasks, newest first, so that recent work is one click away.
9. As a developer, I want to resume a past task from the catalog, so that its draft, Q&A, reviews and rewrite come back exactly as I left them.
10. As a developer, I want a resumed task to become the task I am working in, so that new reviews, answers and sends extend it instead of forking it.
11. As a developer, I want to delete a single task with a cross on its catalog row, so that abandoned work disappears completely, not just from view.
12. As a developer, I want a reload to land on a fresh empty task, so that stale work never sneaks into a new draft unnoticed.
13. As a developer, I want the task store to remember my draft as I type, so that a crash or a reload does not lose the current wording of a task I can resume.
14. As a privacy-conscious user, I want the catalog title to hold at most the 15-character opening, so that the smallest possible draft excerpt is duplicated outside the draft store.
15. As a privacy-conscious user, I want Clear History to delete every task with everything it holds, so that "delete all" stays true.
16. As a study participant, I want the study log to keep attributing every send to its draft, so that study analysis is unchanged by the task layer.
17. As a developer with two tasks on the same workspace, I want answers never to cross tasks, so that one task's decisions never pollute another task's review.
18. As a developer, I want a persisted rewrite to come back when I resume a task, so that I do not re-run Improve needlessly.
19. As a developer, I want editing a draft inside a task to never create a task or clear feedback, so that only a deliberate new-task action leaves work behind.

## Implementation Decisions

- **Task identity.** A task has its own id, generated at initialization. It is not the draft id. The task references the draft id of the draft it was opened with; in the current flows one task holds one draft id, and the model allows a task to hold several drafts over its life. Deep-feedback child constructs (review events, question events, send records) keep their existing storage, shapes and draft-id keys; the task adds a reference layer. No existing event is reshaped.
- **Task store.** One append-only JSONL file in global storage, following the established one-file-per-aggregate pattern. The envelope id is the task id; a task lifecycle produces multiple events ordered by sequence. Event kinds: task started (title, workspace folder, draft id), draft updated (the debounced draft snapshots), improved prompt recorded. The store wraps the draft content that the standalone draft store used to hold; that store and its service retire. Storage shape sketch (decision-rich, from the design work):

  ```text
  Event envelope: { schemaVersion, seq, id: taskId, ts }
  payload: { kind: "started"; title; folderUri; draftId }
         | { kind: "draft-updated"; draftId; text }
         | { kind: "improved-prompt"; draftId; text }
  Task fold: started -> title/draftId; draft-updated -> latest text wins; improved-prompt -> list grows
  ```

- **Placeholder task.** After a reload or a fresh open the panel lands on a new ephemeral, anonymous, empty task: a fresh draft id, empty text, empty Q&A view, no title shown. Nothing is persisted before initialization. Resuming another task discards the placeholder, including any text typed into it below the initialization threshold.
- **Initialization triggers.** Whichever comes first: the draft text reaching 15 characters while typing, a send, or a deep review. On initialization the task appends its started event and its first draft snapshot. The title is the draft's opening characters up to 15, with newlines and tabs collapsed to single spaces and the result trimmed; when the draft is shorter, the title is the whole text treated the same way. The title never changes afterwards.
- **Title dedup.** At initialization, when another task of the same workspace already carries the base title, the title gains `#n`; n is one more than the highest n already in use for that base title among the workspace's tasks at that moment. The suffix is part of the stored title.
- **Manual rename.** The displayed key is updatable in place from the catalog (a pen icon beside the delete cross opens a text box prefilled with the current key; operator clarification, 2026-12-07: actual text, not a greyed placeholder). The rename changes the displayed key only; the task's persisted id is immutable. The new key is trimmed and capped at 80 characters; an empty or unchanged submit keeps the current key; a key another task already shows gains the next `#n`, as at initialization. A rename is a task event that never reorders the catalog. (Operator decision, 2026-12-07.)
- **Current-task label.** A muted label above the draft box shows the current task's title; it shows nothing for the placeholder.
- **Catalog.** An in-panel drop-down. One row per task of the current workspace folder: title, age, and a cross that deletes that task. A New task entry starts a fresh placeholder. Order: newest activity first. Posted to the webview on ready and after every task change.
- **Resume.** The panel adopts the resumed task's draft id, restores the latest draft text, then restores the latest deep review with its Q&A through the existing deep-review view (dimmed when stale), then restores the latest persisted rewrite. The resumed task is the task the panel works in; subsequent reviews, answers, sends and rewrites extend it.
- **New task.** Starts a placeholder with an empty Q&A; it never inherits answers. Answers are validated against the draft id at the existing trust boundary, so stale answers physically cannot cross tasks.
- **Send.** Leaves the task, the draft, the Q&A, the review and the rewrite intact and visible. Only the per-send study counters and the send id reset, so every study-log event keeps today's per-send meaning; the draft timer restarts on the next input, matching today's per-send semantics. Running reviews are not aborted by a send.
- **Improved prompts.** Persisted as task events. Resume restores the latest one. The inherited #89 semantics are untouched: Submit only records answers, and new answers still drop a rewrite written before them.
- **Single-task delete.** The cross removes the task's events from the task store and the records of the task's draft id from the question, review and send stores. Every store is first rewritten to a temporary file; when all temporary writes have succeeded, the renames run children first, task store last, so a failed temporary write aborts the delete with nothing changed and nothing hidden. Corrupt lines and a trailing partial write survive a rewrite unchanged. The delete is idempotent. The study log is untouched: separate, opt-in, and never deleted by a task delete. Per-store rewrite detail as built: each store rewrites atomically (temporary file plus rename), children first, task store last; a failure in one store leaves the earlier stores rewritten and a retry completes the delete, because the delete is idempotent per task and per draft id.
- **Clear History.** Deletes the task store plus the question, review and send stores, as today; the retired draft store is no longer part of it. Settings, the study log and the debug trace stay.
- **Protocol.** The webview-host protocol version moves to 2 with the new message types: new task, open task, delete task (webview to host) and the task catalog list (host to webview). Two more host-to-webview messages carry what the catalog list alone cannot: the current task title for the muted label (also used before the catalog exists) and the task-switch signal that drops the previous task's views. The host and webview constants move together under the pinned protocol test.
- **Study log.** Unchanged events. Task metadata lives only in the task store. Task data is additive and does not reshape the existing events.
- **Decisions this spec adjusts.** (a) The LLD Post design: this slice ships the durable session container and its repository under the Task name; the service orchestration, context bundles, gate policy and fresh-score step stay future work. (b) #89: inherited as-is, not re-litigated. (c) #98 (amend or delete an answer) and #99 (edit staleness) land naturally: the Q&A history is reachable per task, and only the new-task action leaves feedback behind. (d) Parent #25 scope: no full transcript, no whole-repo index, review is pre-send only. (e) Privacy ADRs in the transport area are untouched; no new text leaves the machine through this feature.
- **Ticket-acceptance delta.** The fourth acceptance criterion of #92 ("A reload restores the active task's draft and Q&A") is superseded by the operator's decision: a reload lands on a placeholder task, and the catalog is the restore path. A comment on #92 records this, and the PR body restates it.

## Testing Decisions

- A good test verifies external behavior at an agreed seam, with expected values taken from this spec, never recomputed the way the code computes them.
- Seams, in order of preference (all existing except the one new service seam agreed with the operator):
  1. The task service in core, over the repository port: initialization triggers, title and dedup, catalog fold and order, resume state, delete. Pure unit tier.
  2. The panel host: placeholder landing, send keeps the session, initialization through host flows, resume wiring, Clear History. Existing panel host test file.
  3. The webview: drop-down rendering, the task label, and the exact copy. Headless-Chrome tier.
  4. Walkthroughs: the extension-host e2e suite driving the panel host like its existing panel-driven tests, reading storage back from disk.
- Prior art: the panel host tests for host behavior, the headless-Chrome webview checks for copy pinning, the repository tests for JSONL edge modes, and the numbered e2e walkthroughs for live paths.
- The assertion catalogue is the verification gate, not part of the red-green loop.

## Out of Scope

- Amend or delete a recorded answer (#98); the container only guarantees the Q&A history is reachable per task.
- Keeping deep feedback actionable while the draft is edited (#99); staleness stays per draft hash.
- Few-shot rewrite examples (#88) and folding context gaps into assumptions (#91).
- The remainder of the LLD Post design: service orchestration over context bundles, the gate policy, the fresh-score step, instruction-loading wiring beyond what exists.
- Full transcript, whole-repo index, post-run retrospective (parent #25 exclusions).
- Migration from the retired draft store: the system starts from an empty store, per operator decision.
- Any behavior change for quick-review staleness.

## Further Notes

- The catalog copy is short plain English and pinned by the webview tests in the slice that introduces it.
- Glossary entries land with the first slice: Task, Placeholder task, Task catalog, Opening draft (the draft a task was opened with; its first 15 characters title the task). "Active task" is deliberately not introduced; the placeholder concept replaces it.
- Usage, README and architecture documentation change with the behavior: the panel description, the storage list, the privacy table, and the Clear History wording.
- The fake-CLI e2e harness share and the serial-tier rule stay respected; new walkthroughs follow the existing suite conventions.
