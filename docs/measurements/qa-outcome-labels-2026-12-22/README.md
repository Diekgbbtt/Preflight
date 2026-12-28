# QA outcome-label sensitivity pilot (2026-12-22)

This directory holds the study-kit sensitivity pilot for the footprint-closure outcome-label experiment.
The pre-registration and amendment are in `docs/plans/qa-outcome-label-arbitration.md`.
The results report is `docs/reviews/qa-outcome-label-pilot-results.md`.
The study kit was cloned at commit `f1c1740` in `/Users/diekgbbtt/Preflight/.worktrees/preflight-study-kit`.

## Files

- `drafts.json`: 8 matched pairs (4 per task, 16 drafts) authored from the study-kit briefings; `full` adds one footprint-closure clause, `paired` is the identical base draft without it.
- `pilot-key.json`: shuffled run order and opaque run codes (`R01` to `R16`); maps codes to draft IDs and conditions.
- `runs/Rxx/`: per-run agent output, transcript, score output, summary and result JSON.
- `quick-scores.json`: three shipped-v4 quick-lane calls per draft, with per-draft medians.
- `labels.json`: manual clarification review per run code.
- `analysis.json`: paired outcomes, exact McNemar result, variance and cost summary.

## Commands

```
node scripts/run-ts.mjs scripts/qa-outcome-pilot.ts --prepare
node scripts/run-ts.mjs scripts/qa-outcome-pilot.ts
node scripts/run-ts.mjs scripts/qa-outcome-pilot.ts --status
node scripts/run-ts.mjs scripts/qa-outcome-analyze.ts
```

Quick-lane scoring uses the shipped v4 prompt from `e7d3867` core in a temporary copy of `core/src`, with `scripts/qa-outcome-quick.ts`.
The runner uses only the study-kit tasks, hidden tests, reference solutions, `new-session.sh` and `score.sh`.
