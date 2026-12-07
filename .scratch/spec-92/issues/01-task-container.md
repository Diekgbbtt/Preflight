# 01 - The task container

Parent: spec "Make each enhancement session a task with a catalog (#92)" (.scratch/spec-92.md), ticket #92, parent #25.

**What to build:** every prompt enhancement session lives in a durable task. The panel starts on an ephemeral anonymous placeholder task. When the draft reaches 15 characters, or when the user sends or deep-reviews a shorter draft, the task materializes in the task store: its own id, titled after the opening draft (first 15 characters, newlines collapsed, trimmed, `#n` deduplicated per workspace). The task keeps holding the draft as it changes through debounced snapshots, and records each improved prompt. The deep-feedback child constructs keep their storage, shapes and draft-id keys; the task references the draft it was opened with. A send leaves the task, the draft, the Q&A, the review and the rewrite intact and visible; only the per-send study counters and the send id reset. A reload or a fresh open lands on a new placeholder with nothing inherited. The standalone draft store and its service retire; their role is absorbed. Clear History deletes the task store plus the question, review and send stores. The panel shows the current task's title as a muted label above the draft box; the placeholder shows no title.

**Blocked by:** none - can start immediately.

**Status:** ready-for-agent

- [ ] A send leaves the current task, its draft and its Q&A intact (ticket #92 acceptance criterion 1).
- [ ] A reload lands on a placeholder task with an empty Q&A; nothing auto-restores (records the operator-approved mechanism change to #92's fourth criterion).
- [ ] A task initializes at 15 characters, on send, or on a deep review, whichever comes first; the title follows the title rule, deduplicated with a monotonic `#n` per workspace.
- [ ] The draft text and the improved prompts of an initialized task persist and read back from the task store.
- [ ] The question, review and send stores keep their shapes; the task adds a reference layer only.
- [ ] The draft service and its file retire; Clear History deletes the task store, questions, reviews and sends, and keeps settings, the study log and the debug trace.
- [ ] The task service lives in core, free of VS Code imports, over the repository port, with the narrow interface agreed in the spec.
- [ ] The glossary gains Task, Placeholder task, Task catalog and Opening draft; usage, README and architecture docs name the new store and the send behavior.
- [ ] npm run typecheck && npm test && npm run build passes.
