# 02 - The task catalog, resume and new task

Parent: spec "Make each enhancement session a task with a catalog (#92)" (.scratch/spec-92.md), ticket #92, parent #25.

**What to build:** the panel gains a drop-down task catalog. It lists the tasks of the current workspace, newest activity first, one row per task with its title and age, plus a New task entry at the top. Picking a task resumes it: the panel adopts that task's draft id, restores the draft text, then the latest deep review with its Q&A through the existing deep-review view (dimmed when stale), then the latest persisted rewrite. The resumed task becomes the task the panel works in; later reviews, answers, sends and rewrites extend it. The New task entry starts a fresh placeholder with an empty Q&A; no answer ever crosses tasks, because answers are validated against the draft id at the existing trust boundary. The webview-host protocol moves to version 2 with the new message types: new task, open task (webview to host) and the task catalog list (host to webview). All new copy is short plain English and pinned by the headless-Chrome webview tests.

**Blocked by:** 01 - The task container.

**Status:** ready-for-agent

- [ ] The catalog lists the workspace's tasks, newest first, titled after each opening draft (ticket #92 acceptance criterion 3).
- [ ] Opening a past task resumes it: draft, Q&A and reviews return, and it becomes the active working task.
- [ ] A new task starts with an empty Q&A and does not inherit earlier answers (ticket #92 acceptance criterion 2).
- [ ] A resumed task's persisted rewrite comes back; the inherited #89 semantics are unchanged.
- [ ] The placeholder is discarded on resume or new task, including text typed into it below the initialization threshold.
- [ ] The protocol version is 2, the host and webview constants match under the pinned test, and unknown-type rejection keeps protecting the boundary.
- [ ] The catalog refreshes on ready and after every task change, and shows only the current workspace's tasks.
- [ ] The drop-down, the task label and the empty-catalog state render with pinned copy in the headless-Chrome tier.
- [ ] npm run typecheck && npm test && npm run build passes.
