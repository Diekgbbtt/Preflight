# 03 - Deleting a single task

Parent: spec "Make each enhancement session a task with a catalog (#92)" (.scratch/spec-92.md), ticket #92, parent #25.

**What to build:** every catalog row carries a cross that deletes that one task atomically. The delete physically removes the task's events from the task store and the records of the task's draft id from the question, review and send stores, so the task's draft history, Q&A, reviews and exact sent prompts vanish from disk. Each store is rewritten through a temporary file plus rename, children first, task store last; corrupt lines and a trailing partial write survive a rewrite unchanged. A failed rewrite aborts the delete with nothing hidden. The delete is idempotent: a second click on an already deleted task changes nothing. The study log is untouched: separate, opt-in, never deleted by a task delete. Clear History stays independent. The catalog refreshes after the delete; if the deleted task was the one the panel works in, the panel lands on a placeholder.

**Blocked by:** 02 - The task catalog, resume and new task.

**Status:** ready-for-agent

- [ ] The cross deletes exactly one task: its draft history, questions, reviews and send records are gone from disk, and nothing else is touched.
- [ ] A second click on a deleted task changes nothing (idempotent).
- [ ] A failed rewrite aborts the delete; the task stays visible and usable.
- [ ] Corrupt lines and a trailing partial write survive a rewrite unchanged.
- [ ] The study log keeps every event it had before the delete.
- [ ] Deleting the working task lands the panel on a placeholder.
- [ ] The delete copy and the cross render with pinned copy in the headless-Chrome tier.
- [ ] npm run typecheck && npm test && npm run build passes.
