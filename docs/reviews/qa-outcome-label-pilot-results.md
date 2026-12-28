---
artifact: experiment-results
version: "1.0"
created: 2026-12-22
status: completed
---

# Experiment Results: Footprint-closure outcome-label sensitivity pilot (study-kit tasks)

Intermediary measurement artifacts: branch `feat/prompt-eval-qa` at commit `faafc42`, under `docs/measurements/qa-outcome-labels-2026-12-22/`.

## Summary

| Attribute | Value |
|---|---|
| **Experiment ID** | qa-outcome-labels-2026-12-22 |
| **Experiment Name** | Footprint-closure outcome-label sensitivity pilot on study-kit tasks A and B |
| **Status** | Completed; inconclusive for footprint closure because of a ceiling effect; owner accounted the outcome-label QA session as passed on 2026-12-22 |
| **Duration** | 2026-12-22 (single day) |
| **Traffic Allocation** | Paired within task: 8 pairs (4 task A, 4 task B); shuffled run order with opaque codes |
| **Total Sample Size** | 16 agent runs (8 pairs) and 48 quick-lane calls |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `docs/plans/qa-outcome-label-arbitration.md` (amendment 2026-12-22) |
| **Raw data** | `docs/measurements/qa-outcome-labels-2026-12-22/` |

## Hypothesis recap

**Original hypothesis (H-FC1):**

> Matched drafts that state a footprint-closure leaf (a named consequence, a settled or delegated decision, a work order, a rollback path or a priority) achieve a higher first-send success rate under a real coding agent than the same drafts without that leaf.

**Pilot success criteria:**

- Primary outcome: `succeeded-first-send`, defined as all 4 open details (`A1-A4` or `B1-B4`) scored `MET`.
- Pilot goal: check outcome variance and whether footprint variants move hidden-test results before scaling.
- The pilot is not powered to change the rubric truth or to apply the +15 percentage-point re-anchoring rule from the main plan.

## Results

### Primary metric: succeeded-first-send

| Variant | Succeeded-first-send | Sample Size | 95% Wilson CI |
|---|---|---|---|
| Full (with footprint closure) | 8/8 (100%) | 8 pairs | 67.6% to 100% |
| Paired (without footprint closure) | 8/8 (100%) | 8 pairs | 67.6% to 100% |

**Observed Difference:** 0.0 percentage points.

**Statistical Significance:**
- Discordant pairs: 0 full-only, 0 paired-only.
- Exact two-sided McNemar p-value: 1.000.
- Statistically significant: No.
- The paired-difference confidence interval is not estimable from zero discordant pairs.

**Interpretation:**

The experiment hit a ceiling: all 16 agent runs scored 4 of 4 open details `MET`.
The hidden-test oracle produced no outcome variance, so the pilot cannot distinguish an effect of footprint closure from no effect.
This is a failure of the pilot's sensitivity check, not evidence that footprint closure lacks outcome value.

### Secondary metrics

| Metric | Full | Paired | Difference | Significant? |
|---|---|---|---|---|
| Mean open details `MET` (0-4) | 4.0 | 4.0 | 0.0 | Not tested |
| Decoy `A5`/`B5` `MET` | 8/8 | 8/8 | 0 | Not tested |
| Guardrail `G1` `MET` (task B only, 4 runs per arm) | 4/4 | 4/4 | 0 | Not tested |
| Clarification label | 0/8 | 0/8 | 0 | Not tested |
| Quick-lane mean median score (v4, haiku) | 97.0 | 88.0 | +9.0 | Descriptive |
| Quick-lane mean `changeReq` | 18.75 | 15.0 | +3.75 | Descriptive |
| Quick-lane pairs with `changeReq` 20 vs 15 | 6 of 8 pairs | - | - | Manipulation check |
| Agent wall-clock median | 59.5 s | 52.1 s | +7.4 s | Descriptive |
| Agent cost, total | $1.5860 | $1.5284 | +$0.0576 | Descriptive |

The quick-lane manipulation check detected the footprint clause in 6 of 8 pairs.
The four footprints were: work order (`p1`), settled decision (`p2`), priority (`p3`) and named cross-component consequence (`p4`).
The quick lane raised `changeReq` from 15 to 20 in both tasks for `p1` to `p3`, but not for `p4`.
All 48 quick-lane replies parsed; the quick-lane total cost was $0.0892.

### Guardrail metrics

| Metric | Result | Threshold | Status |
|---|---|---|---|
| Decoys preserved (`A5`/`B5`) | 16/16 | No degradation | Pass |
| Task B guardrail `G1` | 8/8 | No degradation | Pass |
| `package.json` unchanged | 16/16 | No new dependency | Pass |
| Clarification requests | 0/16 | Recorded separately | Pass |
| Timeouts / scoring errors / malformed replies | 0/16 | No invalid labels | Pass |
| Permission denials | 0/16 | None | Pass |

The study kit's `verify-tasks.sh` passed before the run: every starter failed the open details and every reference solution passed all details.
The agent pilot used `claude-opus-5-5` via Claude Code CLI 2.1.345, effort `medium`, permission mode Auto, with the study-kit safe-mode environment.
Agent cost totalled $3.1145 and quick-lane cost totalled $0.0892, for $3.2037 overall.

## Segment analysis

### By task

| Task | Full success | Paired success | Mean open details | Quick-lane full / paired score |
|---|---|---|---|---|
| A: shop search | 4/4 | 4/4 | 4.0 / 4.0 | 97.0 / 88.0 |
| B: account settings | 4/4 | 4/4 | 4.0 / 4.0 | 97.0 / 88.0 |

### By footprint leaf

| Leaf | Pairs | Full success | Paired success | Quick-lane `changeReq` full / paired |
|---|---|---|---|---|
| Work order (`p1`) | 2 | 2/2 | 2/2 | 20 / 15 |
| Settled decision (`p2`) | 2 | 2/2 | 2/2 | 20 / 15 |
| Priority (`p3`) | 2 | 2/2 | 2/2 | 20 / 15 |
| Named consequence (`p4`) | 2 | 2/2 | 2/2 | 15 / 15 |

### Segment insights

No task or leaf showed a differential outcome because every run succeeded on all open details.
The quick-lane score nevertheless differed by condition for the first three leaves, which confirms that those clauses were present in the full drafts.
The named-consequence clause (`p4`) did not move the quick-lane `changeReq` score.

## Visualization

Not applicable: the primary outcome was identical in every run.

## Learnings

### What we learned

1. **The study-kit hidden tests are at ceiling for these complete drafts.** All 16 runs scored 4 of 4 open details, with no failures, timeouts, scoring errors or clarification requests.

2. **The pilot achieved its sensitivity check by failing it.** The oracle cannot detect a footprint-closure effect on these tasks because the complete drafts already satisfy every hidden-test detail in both conditions.

3. **The manipulation was real for three of four leaves.** The shipped quick lane raised `changeReq` from 15 to 20 for work order, settled decision and priority in both tasks, and raised the weighted score from 88 to 100.

4. **Named consequence did not register with the quick lane.** The `p4` full and paired drafts both scored `changeReq` 15, so that clause may need clearer wording or a different leaf for a future manipulation check.

### Surprising findings

- Every agent solved its task on the first headless prompt in every condition; the agent took 4 to 10 turns and 33.7 to 77.8 seconds.
- The complete-draft design removed the open-detail gap that the study kit's hidden tests measure, leaving no outcome room for a footprint effect.

### What we still don't know

- Whether footprint closure improves first-send success under a sensitive outcome oracle.
- Whether tasks with genuinely open decisions, rollback consequences or work-order trade-offs would show an effect.
- Whether partially specified drafts would show a footprint effect that complete drafts cannot.
- Whether another task suite or model would avoid the ceiling.

## Recommendation

### Decision: Iterate

**Rationale:**

The pilot produced no outcome variance: 8/8 full and 8/8 paired runs succeeded, and exact McNemar p = 1.000.
The pre-registered re-anchoring rule does not fire, and the ceiling makes any truth change unjustified.
Scaling the same two-task hidden-test design would waste budget without answering the footprint-closure question.

### If Iterating

- **What to change:** replace the outcome oracle with tasks and hidden tests that can respond to footprint closure, and use drafts with open details or decision points rather than fully specified drafts.
- **Manipulation check:** keep the paired design, the quick-lane check and the shuffled opaque run codes; fix or replace the named-consequence manipulation that the quick lane did not detect.
- **Pre-registration:** write a new power analysis and sensitivity gate before scaling; keep the +15 percentage-point decision rule and do not change truth 20 until an informative outcome set exists.
- **Truth:** keep the three v3h truth-risen cases at `changeReq` 20; do not re-anchor from this pilot.

## Next steps

| Action | Owner | Due |
|---|---|---|
| Keep the footprint-closure truth at 20; record the pilot as inconclusive | Repository owner | 2026-12-22 |
| Do not scale the two-task study-kit hidden-test design as-is | Evaluation agent | 2026-12-22 |
| Design a sensitive footprint-closure outcome oracle and task set | Evaluation agent | next cycle |
| Investigate the quick-lane miss on the named-consequence clause | Evaluation agent | next cycle |
| Run the scaled paired experiment after the new oracle passes a sensitivity check | Repository owner + agent | next cycle |

## Appendix

### Owner accounting

The owner accounted the outcome-label QA session as passed on 2026-12-22.
The ceiling is a sensitivity result of this pilot oracle, not evidence against footprint closure.
Truth 20 for the three truth-risen cases stays unchanged.

### Raw data

- Drafts and key: `docs/measurements/qa-outcome-labels-2026-12-22/drafts.json`, `pilot-key.json`.
- Labels: `docs/measurements/qa-outcome-labels-2026-12-22/labels.json`.
- Quick scores: `docs/measurements/qa-outcome-labels-2026-12-22/quick-scores.json`.
- Analysis: `docs/measurements/qa-outcome-labels-2026-12-22/analysis.json`.
- Per-run artifacts: `docs/measurements/qa-outcome-labels-2026-12-22/runs/R01` to `R16`.
- Study kit: `/Users/diekgbbtt/Preflight/.worktrees/preflight-study-kit` at commit `f1c1740`.
- Runner and analysis scripts: `scripts/qa-outcome-pilot.ts`, `scripts/qa-outcome-quick.ts`, `scripts/qa-outcome-analyze.ts`.

### Statistical methodology

- Design: 8 matched pairs; one run per draft; run order shuffled with seed 20261222.
- Primary outcome: binary `succeeded-first-send`, true only when all 4 open details are `MET`.
- Test: exact two-sided McNemar test on paired outcomes.
- Intervals: Wilson 95% score interval on each arm; paired difference interval is undefined with zero discordant pairs.
- Sample size: n = 8 pairs; the pilot is not powered for a confirmatory effect and claims no significance.
- Single model, single day, single machine; no cross-model replication.

### Known issues and limitations

- The agent pilot used headless `claude -p --permission-mode auto` and not the study kit's interactive VS Code session; the prompt contained the complete task details and the briefing packet was not given to the agent.
- OS-level network isolation was not enforced because the cloud agent CLI needs network access to the model API; package installation was completed before the runs.
- Clarification labels were reviewed by automated transcript scanning plus result inspection; no separate blind second rater was used for this pilot.
- The study kit's extension build is not used by the pilot; the experiment uses only the kit tasks, hidden tests, reference solutions and scoring scripts.
- The pilot cannot re-anchor the 15 Preflight-case truths because the kit tasks are a different task set.
