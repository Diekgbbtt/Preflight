# QA residual measurement plan (2026-12-22)

Status: owner accounted the QA residuals session as passed on 2026-12-22.
Outcome-label sensitivity pilot executed; prompt v6 standing probes executed, the product panel gate failed at 6/15 all-zero, and R1 stopped the remaining suites; the quick review lane is being improved by a parallel agent.
Scope: the four residual items carried by Phase H of the prompt-eval cascade.
This plan is written before any live measurement run, per the pre-registration discipline.

## Changes under test

1. Sentence-granular fixtures (`scripts/grader-pathology-fixtures.json` version 1.1): 9 fragment states across 5 trajectories gain terminal punctuation; an integration state is always a complete sentence.
2. Quick prompt v6 (`QUICK_PROMPT_VERSION`): role-first specification assessment framing (the draft is the object of review, not a task; a named product area, surface or capability counts as its leaf even when vague; a short or one-line draft is a complete draft; only an empty draft has zero dimensions), with the imperative-sentence special clauses removed from the framing and injection guard. Prompt v5 was never measured live and is superseded by v6.
3. Quick benchmark redesign (`scripts/quick-benchmark.ts`): each variant is parsed with its own reply contract, the timed section excludes warm-up and health probes, and valid-median latency drives the cross-prompt comparison.
4. Outcome-label arbitration plan for the footprint-closure ground (`docs/plans/qa-outcome-label-arbitration.md`): pre-registered protocol, not executed.

## Standing gates (must pass before any suite)

1. Fixture sentence-granularity check: `--check-fixtures` exits 0 over 8 trajectories and 29 integration states.
2. Research collapse probe: `probe --text it1 --runs 3` reports all-zero 0/3.
3. Product imperative panel probe: `probe --product --text panel --runs 3` reports all-zero 0/15 across `catalog-vague`, `rules-vague`, `answers-vague`, `gaps-vague`, `fewshot-vague`, with 0 unparsable replies.
4. Proof probe: `probe --text guessed --runs 2` reports `successCriterions` 20 on both runs.

Any red standing gate stops the run and returns to the affected fix.

## Pre-registered thresholds

### Prompt v6 correctness on the t0 suite (15 cases x 3 runs)

5. Median correctness per top is not below the v4 baseline: context 1.00, changeReq 1.00, successCriterions 0.87 on all 15 cases.
6. No top falls below its v2 counterpart: context 0.91, changeReq 1.00, successCriterions 0.64.
7. Cross-check reject rate is at most 0.05; malformed replies are counted separately.
8. Attribute-accuracy proxy: mean per-top drift at most 5; within-one-step share at least 0.80 per top.
9. Latency guardrail: median at most 20 s, p90 at most 30 s.

### Trajectory suite on fixtures 1.1 and prompt v6 (8 fixtures, 3 runs per state)

10. The initial t0 gate passes on the two bimodal collapse cases (`catalog-vague`, `rules-vague`); 8 of 8 gate-passed is the target.
11. Inversion rate at most 0.045; integrity violation rate at most 0.059 (the v3hfix2 levels).
12. Plateau-adjusted stagnation stays below 0.44; saturation mean matched proportion is at least 0.65.
13. The delegation pair stays clean: delegation-strong t0 changeReq within one step of truth; guessed-file iteration 3 with no inversion and no integrity violation.
14. Cross-check reject rate is at most 0.05; the old clause-fragment events on `gaps-vague` and `answers-vague` must not recur.

### Quick benchmark cross-prompt latency

15. Baseline and current replies each validate under their own contract; 3 of 3 valid replies per variant is the target for a reported guardrail.
16. Cross-prompt latency comparison uses the valid-median values `beforeValidMedianMs` and `afterValidMedianMs`.
17. Guardrail: valid after-median at most 20 s and valid after-p90 at most 30 s.
18. If validity is below 3 of 3 on either variant, the benchmark reports the validity gap and makes no clean latency claim; investigate the rejection reason first.

### Outcome-label arbitration

19. The footprint-closure protocol is pre-registered separately in `docs/plans/qa-outcome-label-arbitration.md`.
20. No truth changes until the agent outcome labels are collected and the pre-registered decision rule fires.

## Refutation and stop rules

- R1: any all-zero reply on the imperative panel probe or the research collapse probe stops the prompt v6 run.
- R2: a t0 correctness regression below the v4 baseline stops prompt v6; do not trade correctness for the collapse fix.
- R3: cross-check reject rate above 0.05 re-opens the ship gate.
- R4: trajectory inversion or integrity above the bars is reported as a residual miss, not hidden by changing the metric definitions.
- R5: an invalid benchmark reply is never counted as a valid latency sample for the guardrail.

## Execution order (when unblocked)

1. Build both bundles and verify the v6 role marker sentence in the bundled prompt.
2. Run `--check-fixtures` and the three standing probes.
3. Run the t0 suite: `node <bundle> docs/measurements/prompt-eval-qa-2026-12-22 --t0-suite --runs 3 --label qa-v6`.
4. Run the trajectory suite: `node <bundle> docs/measurements/prompt-eval-qa-2026-12-22 --runs 3 --label qa-v6`.
5. Run the quick benchmark with `PREFLIGHT_BENCH_OUTPUT=docs/measurements/prompt-eval-qa-2026-12-22/quick-benchmark.json` and `PREFLIGHT_BENCH_ROUNDS=3`.
6. Run the outcome-label arbitration session per its own plan.
7. Write the results report with the gates, thresholds, verdicts and any residual misses.

## Results (2026-12-22)

Deterministic verification before the live probes:

- `npm run typecheck`: pass.
- `vitest run`: 49 files, 1007 tests pass; the quick prompt and review suites pass 59 tests with the updated v6 snapshot.
- `--check-fixtures`: pass (8 trajectories, 29 integration states).
- Both eval bundles rebuilt; each contains the v6 role marker sentence.

Standing gates:

| Gate | Result | Verdict |
|---|---|---|
| 1 Fixture sentence-granularity | 8 trajectories, 29 states pass | Pass |
| 2 Research collapse probe (`it1`, 3 runs) | all-zero 0/3 | Pass |
| 3 Product imperative panel probe (5 drafts x 3 runs) | all-zero 6/15 | Fail |
| 4 Proof probe (`guessed`, 2 runs) | `successCriterions` 20 on both runs | Pass |

The panel probe reported no unparsable replies.
Per-draft all-zero counts: `catalog-vague` 1/3, `rules-vague` 3/3, `answers-vague` 0/3, `gaps-vague` 1/3, `fewshot-vague` 1/3.
The earlier v6 variant before the assessment sentence scored all-zero 3/15.

Stop rule outcome: standing gate 3 failed, so R1 stopped the prompt v6 run.
The t0 suite, trajectory suite and quick benchmark were not executed; thresholds 5 to 18 remain unmeasured for v6.
Standing gates 2 and 4 use the independent v3h system prompt and do not exercise quick prompt v6.
Diagnostic temporary probes on v4, v5 and further v6 variants show the collapse persists across all of them.
The full gate record is in `docs/measurements/prompt-eval-qa-2026-12-22/standing-gates.md`.

## Bundle rebuild commands

```
npx esbuild scripts/eval-grader-pathology.ts --bundle --platform=node --format=esm --outfile=/private/var/folders/gs/p9fl4f1s1yqfl8801x50nhjc0000gn/T/opencode/eval-grader-pathology.mjs --alias:vscode=./scripts/vscode-stub.ts
npx esbuild scripts/debug-v3h-collapse.ts --bundle --platform=node --format=esm --outfile=/private/var/folders/gs/p9fl4f1s1yqfl8801x50nhjc0000gn/T/opencode/debug-v3h-collapse.mjs --alias:vscode=./scripts/vscode-stub.ts
```

Fixture check (no model calls):

```
node /private/var/folders/gs/p9fl4f1s1yqfl8801x50nhjc0000gn/T/opencode/eval-grader-pathology.mjs docs/measurements/grader-pathology-2026-12-09 --check-fixtures
```

## Blocker record (2026-12-22)

- The live Claude CLI returned `Credit balance is too low` earlier on 2026-12-22; credit was restored before the outcome-label pilot ran.
- The outcome-label sensitivity pilot executed 16 agent runs and 48 quick-lane calls; results are in `docs/reviews/qa-outcome-label-pilot-results.md`.
- Owner accounted the QA residuals session as passed on 2026-12-22, including the outcome-label QA session.
- The quick review lane is being improved in parallel by another agent.
- The prompt v6 standing probes executed on 2026-12-22; gate 3 failed at all-zero 6/15 and R1 stopped the t0 suite, trajectory suite and quick benchmark. Prompt v5 was revised to v6 before any live run, and the v6 run carries the same pre-registered thresholds.
- Deterministic verification completed: fixture check, 1007 unit tests, typecheck, build, e2e 25 of 25, fake-CLI validation of the probe panel mode, and fake-CLI validation of the benchmark pipeline.
