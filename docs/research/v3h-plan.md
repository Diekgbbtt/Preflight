# v3h execution plan (frozen 2026-12-09)

Stick to this plan strictly. Each stage has a completion gate; a failed gate stops the run at that stage.

## Frozen decisions (owner Q&A, 2026-12-09)

1. Union banding: the grader counts leaves per middle, bands each middle 0-20, and bands each top over the union of leaves in its subtree; the reply carries 3 tops plus 6 middles; the harness validates both.
2. changeReq grounds: THREE grounds - functional (capability with contract or beneficiary), target grounding (surface named for the change with what changes there), footprint closure (a settled or delegated decision, a named consequence, or a work order, as one ground). DEFAULT TAKEN: this question was unanswered; veto before the first live call.
3. nonFunctional: conditional, stated-only; absence neither helps nor hurts.
4. Top changeReq truths ABSORB the new grounds; rule-first re-derivation; three mid-case truths rise 15 to 20, documented.
5. Unverifiable-name cap binds the target middle only; the top changeReq is not capped.
6. Gates proportional on the 0-60 total: clear at 48 or more, needs-work at 33 or more; level shifts documented.
7. One leaf per sentence (dominant speech act); no double counting.
8. Control: today's v2 measurements reused (same day, same protocol); v3h prompt carries two disjoint-domain examples; parse-failed calls are errors; median over valid runs; fewer than 2 valid runs = error state; same 4 trajectories x 3 iterations; deep lane untouched (same captures, same integrations); 3 runs per state.
9. Acceptance: thresholds + report-only (below).
10. Research depth: compressed addendum (corpus re-map + fetched evidence + KILL check), no new snowballing.

## Stages

| # | Stage | Work | Completion gate | Feedback loop |
|---|---|---|---|---|
| S1 | Research addendum | Corpus addendum: re-map 50 records onto v3h; integrate fetched hierarchical evidence as REC-H1..H11; KILL check on single-call union-banded hierarchical scoring | KILL verdict recorded; if KILL fires, stop and report, no implementation | Addendum written before any code |
| S2 | Design freeze | v3h rubric text, reply contract, parser, adapter (scripts/grader-pathology/v3h.ts); v3h truth file with rule-first derivation and per-case rationale | Parser validates ranges and steps; truth file passes the runner's assertions | Read-back of the prompt and truth file before any live call |
| S3 | Scaffold wiring | QuickReviewService gains optional cfg (system, parse, scoreAxes, thresholds); runner gains the --v3h profile (3 effective axes, gate at 2 of 3, targeted-axis mapping, v3h truths) | Build clean | esbuild build is gate 1 |
| S4 | Dry verification | --dry writes a v3h t0 request; read it back | Prompt renders the frozen rubric and contract exactly | Read-back is gate 2; no live call before it passes |
| S5 | t0 suite | 11 cases x 3 runs (33 live calls) -> out-t0-v3h.json | Parse errors at most 1; correctness summary printed | Inspect summary before S6 (gate 3) |
| S6 | Trajectory suite | 4 trajectories x 4 states x 3 runs (48 live calls) -> out-v3h.json | All 4 gates evaluate; profile printed | Inspect profile before S7 (gate 4) |
| S7 | Comparison and report | Control-vs-treatment tables; acceptance evaluation; results doc per measure-experiment-results | Acceptance evaluated against the pre-registered thresholds; report-only either way | Chat report cites the doc |

## Pre-registered acceptance (decides the hypothesis; mixed results reported as-is, no prompt iteration)

- Each top axis correct rate at least its v2 counterpart, on all-11 and on the ambiguous pool: context at least 0.91 and 1.00; changeReq at least 1.00 and 1.00 (against the v3h truths); successCriterions at least 0.64 and 0.63.
- Stagnation rate below 0.44 (v2: 11/25); inversion rate at most 0.04 (1/25); integrity violation rate at most 0.059 (2/34); rates on mapped top-axis denominators, raw counts reported too.
- Saturation: mean matched proportion across the 4 trajectories at least 0.65 (v2 mean 13/20).
- Delegation pair: delegation-strong t0 changeReq within one step of its truth (20, so 15 or 20); guessed-file iteration 3 with no inversion and no integrity violation.

## Abort and backtrack conditions

- KILL fires at S1: stop, report.
- Build or dry gate fails: fix, repeat the gate; no live calls until passed.
- Parse errors exceed 1 in S5: stop, inspect the reply texts, fix the parser contract only (not the rubric), rerun S4-S5.
- Acceptance fails: report as-is; no bounded iteration (owner's choice: thresholds + report-only).
