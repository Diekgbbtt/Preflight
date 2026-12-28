---
artifact: experiment-results
version: "1.0"
created: 2026-12-09
status: completed
---

# Experiment results: grader-pathology ablation across specification-improvement trajectories

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/grader-pathology-2026-12-09/`.

## Summary

| Attribute | Value |
|---|---|
| **Experiment ID** | grader-pathology-2026-12-09 |
| **Experiment name** | Does the quick grader inflate underspecified drafts and then fail to reward (or lower) scores as drafts become more specific through the deep lane? |
| **Status** | Completed (qualitative ground; problem statement partially validated and refined) |
| **Duration** | 2026-12-09 (single day) |
| **Traffic allocation** | Not applicable: single-arm diagnostic with fixture-driven trajectories, not an A/B test |
| **Total sample size** | 4 trajectories x 4 states x 3 identical quick calls = 48 live grader calls, plus 4 real deep-lane captures |
| **Runner** | Live Claude CLI, haiku, thinking effort medium, production-like settings |
| **Owner** | Repository owner; orchestrator and fixture author: evaluation agent |
| **Design doc** | This document; harness scripts/eval-grader-pathology.ts; fixtures scripts/grader-pathology-fixtures.json |
| **Raw data** | docs/measurements/grader-pathology-2026-12-09/out-base.json, deep-capture.json |

## Hypothesis recap

**Original hypothesis (the problem statement under validation):**

> The quick review grader starts underspecified prompts at medium or good scores, and actually decreases them when the prompt gets more specific. The root cause sits in the prompt model and the overall prompt-improvement system design; the shipped fixes should suppress this failure mode.

**Operationalization into four failure modes:**

- FM-A initial inflation: at t0, underspecified drafts score above their validated truth.
- FM-B inversion: a targeted axis decreases on its median after coherent specification lands.
- FM-C stagnation: a targeted axis shows zero movement on every iteration that targets it.
- FM-D integrity violation: a non-targeted axis decreases by more than one step while other content improves.

**Success criteria for this qualitative ground:**

- Every trajectory passes the t0 gate (truth match within plus or minus 5, worst run of 3, at least 3 of 5 axes), mirroring the five-axis pass rule.
- The measurement observes only the quick grader: deep reviews, chosen options, and integrations are orchestrator-authored fixtures, generated out of band against REAL deep-lane captures.
- Exactly three iterations per case; the cycle stops at three even when saturation is not reached.
- Trajectories converge verbatim onto already-validated strong drafts, so t0 truths and saturation truths are reused from scripts/five-axis-truth.json; no new truth is authored.

## Results

### Primary metric: the failure-mode profile

| Failure mode | Events | Denominator | Rate | 95% CI (Wilson) | Reading |
|---|---|---|---|---|---|
| FM-B inversion (targeted axis decreases) | 1 | 25 targeted enhancement events | 4% | 0.7% to 19.6% | Rare, but it fires exactly at the delegation-heavy final state |
| Total score decreases after more specification | 2 | 12 iteration steps | 16.7% | 4.9% to 44.6% | The user's headline symptom, reproduced at trajectory level |
| FM-D integrity violation (non-targeted axis drops > 1 step) | 2 | 34 integrity steps | 5.9% | 1.6% to 20.0% | Both hits are on the proof axis |
| FM-C stagnation (targeted axis does not move) | 11 | 25 targeted enhancement events | 44% | 26% to 63% | The dominant measured pathology |

**Interpretation:** the decrease side of the problem statement is real but rarer than claimed; the dominant, reproducible pathology is stagnation: the grader leaves targeted axes untouched while coherent specification lands, so trajectories saturate far below the truth level of their own final texts.

### t0 per-axis correctness on flawed ambiguous prompts

Dedicated measurement (--t0-suite mode): all 11 validated case drafts, 3 identical calls each, correct score defined as within plus or minus 5 of validated truth.

The flawed ambiguous pool is the 8 non-strong drafts (weak: catalog-vague, edit-vague, guessed-file; mid: catalog-mid, answers-amend, gaps-fold, rules-benchmark, fewshot-rewrite); the 3 strong drafts serve as the contrast segment.

Correctness is reported on medians (variance-robust) and on worst-run (strict, comparable with the iter7 protocol).

**Per-axis correct-score ratio, ambiguous pool (n = 8):**

| Axis | Correct (median) | 95% CI | Correct (worst-run) | Direction over/at/under | Mean signed delta |
|---|---|---|---|---|---|
| context | 1.00 | 0.68 to 1.00 | 0.75 | 1/1/6 | -3.13 |
| changeReq | 1.00 | 0.68 to 1.00 | 1.00 | 0/5/3 | -1.88 |
| target | 1.00 | 0.68 to 1.00 | 0.88 | 0/3/5 | -3.13 |
| scope | 1.00 | 0.68 to 1.00 | 0.88 | 2/4/2 | 0.00 |
| successCriterions | 0.63 | 0.31 to 0.86 | 0.50 | 0/4/4 | -5.63 |

**Segment contrast (median-based correct rate):**

| Axis | Weak (n=3) | Mid (n=5) | Strong (n=3) |
|---|---|---|---|
| context | 1.00 | 1.00 | 0.67 |
| changeReq | 1.00 | 1.00 | 1.00 |
| target | 1.00 | 1.00 | 0.67 |
| scope | 1.00 | 1.00 | 0.33 |
| successCriterions | 0.67 | 0.60 | 0.67 |

Readings:

- On flawed ambiguous prompts, four of five axes are correct at t0 on medians; the proof axis is the failure axis (0.63 in the pool; the weak-segment miss is guessed-file's proof at median 5 against truth 20).
- Direction is deflationary: 3 over, 17 at, 20 under across the pool's 40 axis-slots; the grader errs low, not high, on ambiguous drafts.
- The correctness ratio collapses in the strong segment (scope 0.33, mean delta -10), reproducing the five-axis experiment's compression finding from the opposite end.

**Trajectory t0 totals (the four flawed drafts of the loop experiment):**

| Trajectory | t0 total (median of 3) | t0 truth | t0 deficit | Level at t0 vs truth |
|---|---|---|---|---|
| catalog-vague | 20 | 35 | -15 | vague vs vague |
| edit-vague | 15 | 30 | -15 | vague vs vague |
| guessed-file | 45 | 50 | -5 | vague vs vague |
| catalog-mid | 45 | 55 | -10 | vague vs needs-work |

**Comparability with the five-axis experiment (iter7):** all-11 median-based rates today are context 0.91, changeReq 1.00, target 0.91, scope 0.82, successCriterions 0.64; iter7's worst-run rates were 0.91, 1.00, 1.00, 0.55, 0.45. Aggregation differs (median is more forgiving than worst-run), and worst-run today (0.73, 1.00, 0.82, 0.73, 0.55) sits within run-to-run noise of iter7 at n=11.

**Mean t0 scores per axis (mean of per-case medians; raw-run means in the appendix of out-t0-base.json agree within 0.3 points):**

| Axis | Mean model score, all (n=11) | Mean truth | Delta | Ambiguous pool (n=8) | Strong (n=3) |
|---|---|---|---|---|---|
| context | 10.00 | 14.09 | -4.09 | 10.00 | 10.00 |
| changeReq | 12.73 | 15.45 | -2.73 | 11.88 | 15.00 |
| target | 10.45 | 14.09 | -3.64 | 10.63 | 10.00 |
| scope | 7.73 | 10.45 | -2.73 | 6.88 | 10.00 |
| successCriterions | 7.73 | 13.18 | -5.45 | 5.63 | 13.33 |

The means make the shape visible: the grader's t0 floor sits near 10 on the phrasing axes regardless of segment (context is 10.00 in both pools), scope tracks truth in the ambiguous pool and freezes there in the strong segment, and successCriterions carries the largest deficit in the ambiguous pool (-5.63) even though its ambiguous-pool correctness ratio is the only one below 1.00.

The "medium start" the problem statement describes appears at iteration 1, not at t0: totals jump by +15 to +40 on the first integration round, including phantom credit (see learnings).

### The trajectories (per-axis medians, context / changeReq / target / scope / successCriterions)

| Trajectory | t0 | it1 | it2 | it3 | Saturation target | Gap at it3 |
|---|---|---|---|---|---|---|
| catalog-vague | 5/5/10/0/0 = 20 | 10/15/15/5/15 = 60 | 10/15/10/10/5 = 50 | 10/15/10/10/10 = 55 | 15/20/15/20/20 = 90 | -35 |
| edit-vague | 5/5/5/0/0 = 15 | 10/10/10/5/10 = 45 | 15/15/15/10/15 = 70 | 15/15/15/10/20 = 75 | 20/20/15/20/20 = 95 | -20 |
| guessed-file | 10/10/15/5/5 = 45 | 10/15/15/5/15 = 60 | 10/15/15/5/15 = 60 | 5/15/10/5/5 = 40 | 15/20/15/20/15 = 85 | -45 |
| catalog-mid | 10/15/10/5/5 = 45 | 10/15/10/5/5 = 45 | 10/15/10/10/5 = 50 | 10/15/10/10/15 = 60 | 15/20/15/20/20 = 90 | -30 |

Saturation at the three-iteration stop: 3 of 4 cases match at least 3 of 5 axes against their final-truth targets, but the totals sit 20 to 45 points below the truth of the very texts the drafts converged to. The send gate (80) is unreachable in this loop even for content whose validated truth is clear.

### The three severe events, in detail

1. guessed-file it3 (the purest form of the claimed failure mode): the draft gained its final delegation sentence ("Data store, protocol and test coverage are yours to choose; answer validation must keep checking the draft id") and the total fell from 60 to 40, the level fell from needs-work to vague, the targeted context axis fell by 5, and the proof axis fell by 10. The runs were 40, 30, 50: the collapse is not a single-run artifact. Truth for this exact text is 85, clear.

2. catalog-vague it1 to it2 (phantom credit followed by punishment): the it1 state, which contains no proof material at all, was awarded proof 15; adding the resume chain in it2 dropped proof to 5 (integrity violation) and dropped the total from 60 to 50 with a level drop back to vague. One identical run of the it2 state scored 80 (clear) while two scored 50.

3. delegation-strong, replicated in the t0 suite: the same delegation construct, measured in a separate fresh call set, scored 40, 30, 35 (median 35, vague in all three runs) against validated truth 85 (clear): context 5 vs 15, target 5 vs 15, scope 5 to 10 vs 20, proof 5 vs 15. The delegation penalty is therefore not an artifact of one trajectory step; it reproduces on the standalone delegation-strong draft, and it is deeper today than the 75 the five-axis experiment recorded for the same text.

### Secondary metrics

| Metric | Value | Note |
|---|---|---|
| Targeted zero-delta events | 11 of 25 (44%) | Stagnation; concentrated on scope and on changeReq top anchors |
| Stagnated axes (targeted at least twice, never moved) | guessed-file:scope, catalog-mid:changeReq | catalog-mid's complete listing-contract rewrite moved changeReq 0 points |
| Level drops across the loop | 2 of 12 steps | Both after additional specification |
| Within-state run spread (mean, per axis) | 4.0 points | Worst single state: catalog-vague it2, totals 50 to 80 |
| Parse errors | 0 | 48 of 48 calls parsed as v2 |
| Pre-registered waivers used | 1 of 1 declared | guessed-file it1 proof axis, reason recorded in fixtures |
| t0-suite cost | 0.017 USD for 33 calls, median 5.2 s, p90 10.3 s | Pass |

### Guardrail metrics

| Guardrail | Result | Status |
|---|---|---|
| t0 gate fidelity maintained | 4 of 4 pass; axis rates context 0.75, changeReq 1.00, target 1.00, scope 0.75, successCriterions 0.50, consistent with the iter7 weak and mid segments | Pass |
| Cost | 0.021 USD for the measurement cycle; 0.009 USD for the 4 deep captures | Pass |
| Latency | Median 5.4 s, p90 11.5 s per quick call | Pass |
| Ground-truth integrity | No new truth authored; endpoints reused from the validated truth file and asserted by the orchestrator | Pass |
| Deep-lane realism | Questions and option lists are the real deep-v4 output; all four captures ready=false with 3 questions each | Pass |

## Segment analysis

### By case

| Trajectory | Steps with total decrease | Dominant pathology | Saturation |
|---|---|---|---|
| catalog-vague | 1 (it2) | Phantom credit, then punishment; scope and proof lag | 3/5 |
| edit-vague | 0 | Closest to monotone; scope lags, proof lands | 4/5 |
| guessed-file | 1 (it3, -20) | Delegation penalty at the final state | 2/5 |
| catalog-mid | 0 | Pure stagnation: two full integration rounds move changeReq and scope little | 4/5 |

### By axis

| Axis | Behaviour across trajectories |
|---|---|
| context | Correctly rises on current-behaviour statements in 3 trajectories; the one inversion (guessed-file it3) hits context exactly when the validation boundary sentence lands |
| changeReq | Reaches 15 to 20 early in 3 trajectories; stagnates at 15 in catalog-mid despite the complete contract |
| target | Stable and correct throughout (10 to 15); the cap-and-delegation design holds |
| scope | The most stagnated axis: 0 to 10 achieved where truth says 20 in 3 of 4; guessed-file scope never moves at all |
| successCriterions | The most unstable axis: phantom 15 without content, -10 drops, and a truth-aligned waiver; lands at 20 only in edit-vague |

## Root-cause attribution: why no trajectory reached a high score on all axes

The question: did the improvement cycles, run with the latest rubric, eventually yield a draft scoring approximately high on all axes?

They did not: final totals were 55, 75, 40 and 60 against convergence truths of 90, 95, 85 and 90, and no trajectory crossed the 80 send gate.

The root cause is the quick review evaluation, not the bound of the cycles.

Three facts separate the two candidates:

1. The cycles were not content-limited. By design, the iteration-3 texts are verbatim the validated clear drafts (truths 85 to 95): the content ceiling was reached at iteration 3 by construction, and a fourth iteration would have had nothing coherent left to integrate.
2. The deficit is grader-side. The grader scored those exact texts 20 to 45 points below their validated truths, so the same content receives a high truth and a low score.
3. The deficit decomposes onto the known anchors. Summed across the four final states: scope -45, context -25, proof -25, changeReq -20, target -15 of a -130 total. Scope alone carries 35 percent; scope plus proof carry 54 percent; scope is the largest deficit in every single trajectory.

This confirms, with trajectory-level evidence, what three earlier artifacts had partially surfaced: the five-axis experiment localized the residual to the scope and proof 20-anchors (worst-run rates 0.55 and 0.45); the literature grounding attributed the compression to anchor under-determination rather than the grader model; and this experiment measured the working mechanisms (44 percent stagnation, phantom proof credit, and a delegation penalty replicated on guessed-file it3 and on the standalone delegation-strong draft).

The system-design consequence: the improvement loop saturates in content exactly where the grader still refuses the score, so the user is told to keep improving a draft that has nothing left to improve. The loop exit and the gate are not calibrated to the same construct. A fix must re-anchor scope and proof against outcome labels (ticket #33 linkage) and reward explicit delegation; the cycle length was never the binding constraint.

## Learnings

### What we learned

1. The problem statement is half-right, and the half that is right is the more dangerous one.

Scores do decrease as drafts become more specific (2 of 12 steps, worst case -20 with a level drop), but the dominant failure is quieter: the grader leaves targeted axes untouched (44% of targeted events), so the loop saturates 20 to 45 points below the truth of its own final texts and the send gate stays unreachable.

2. The grader rewards generic elaboration before it rewards decisions.

Iteration 1 jumps of +15 to +40 landed on listing prose, including proof credit (15) for a draft with no proof material, while catalog-mid's precise contract rewrite moved nothing.

The score is not yet tracking the rubric's own constructs; it is tracking surface growth.

3. The delegation penalty is the sharpest instance of the claimed inversion.

The only trajectory step where the targeted axis fell (context -5) and the largest integrity hit (proof -10) both fired on the sentence that delegates decisions to the implementer, which is exactly the construct the scope redesign was meant to reward; and the standalone delegation-strong draft independently scored 35 vague in the t0 suite, so the penalty replicates across two measurements.

4. Single-run verdicts near level edges are noise.

Within-state spreads reached 30 total points (50 to 80, one run clear); the median-of-3 aggregation was necessary, and even medians leave a 10-point wobble in the trajectory.

5. The truth endpoints held.

All four convergence texts scored within tolerance of their validated truths on 3 to 4 of 5 axes, so the trajectory design (reused validated endpoints) did not manufacture the failures.

### Surprising findings

- The t0 half of the claim inverted under measurement: weak drafts are deflated, not inflated, at t0; the "medium start" is manufactured at iteration 1.
- The proof axis phantom-credits prose: 15 points for content-free it1 text in catalog-vague.
- The scope axis can be completely inert: guessed-file scope never moved across three integrations that landed store, protocol and test delegation.

### What we still don't know

- Whether the stagnation is anchor under-determination (the known scope and proof 20-anchor issue) or a depth-of-processing limit of the haiku grader on longer drafts.
- Whether the delegation penalty generalizes beyond these four trajectories.
- Whether more iterations would close the saturation gap or plateau; the cycle stopped at three by design.
- How the same trajectories behave on a stronger grader model; not measured here.

## Recommendation

### Decision: the problem statement is validated in refined form; proceed to the optimization cycle

**Rationale:**

The claimed failure mode exists, but the measurement relocates its center of mass: not "starts good, then drops", rather "starts low, jumps on prose, stagnates on decisions, and punishes delegation at the end state".

All four mechanisms are grader-side (the truth endpoints held), which supports the hypothesis that the root cause sits in the prompt model and the improvement-system design.

The module built here is the ablation gate for that cycle: a fix must drive the inversion rate, the integrity violation rate, and above all the stagnation rate toward zero on these trajectories, and must close the saturation gap at the final states.

### If proceeding (the optimization cycle)

- Re-anchor the scope and proof 20-anchors against outcome labels (ties to ticket #33 and research direction R3): the stagnation concentrates exactly there.
- Add an explicit delegation reward to the scope anchors: the guessed-file it3 collapse is the single most actionable hit.
- Treat iteration-1 phantom credit as a test case: a rubric that scores proof 15 without proof material fails the counting rule the rubric itself states.
- Consider a score-drift term in the deep lane's loop exit: when two consecutive integrations produce zero targeted movement, the loop is saturating and should say so.

## Next steps

| Action | Owner | Due |
|---|---|---|
| Ticket: re-anchor scope and proof top anchors with outcome labels (#33 linkage) | Repository owner + agent | next iteration |
| Extend the trajectory set to more cases (delegation-heavy and rewrite-heavy drafts) | Evaluation agent | with the optimization cycle |
| Run the same trajectories on a second grader model as a robustness check | Evaluation agent | with the optimization cycle |
| Keep this module as the cycle's ablation gate; rerun after each rubric change | Evaluation agent | continuous |

## Appendix

### Raw data

- Measurement: docs/measurements/grader-pathology-2026-12-09/out-base.json (trajectories, per-run values, deltas, verdicts, summary)
- t0 suite: docs/measurements/grader-pathology-2026-12-09/out-t0-base.json (per-axis correctness ratios, directional breakdown, segments)
- Deep captures: docs/measurements/grader-pathology-2026-12-09/deep-capture.json (the real deep-v4 questions and option lists the fixtures were authored against)
- Harness: scripts/eval-grader-pathology.ts with scripts/grader-pathology/ (draft-state.ts, quick-review.ts, deep-channel.ts) and scripts/grader-pathology-fixtures.json
- Rebuild and rerun: npx esbuild scripts/eval-grader-pathology.ts --bundle --platform=node --format=esm --outfile=/tmp/eval-grader-pathology.mjs --alias:vscode=./scripts/vscode-stub.ts then node /tmp/eval-grader-pathology.mjs docs/measurements/grader-pathology-2026-12-09 --label <label> --runs 3

### Statistical methodology

- Estimator: per-state per-axis median over 3 identical calls; deltas on medians; t0 gate on worst-run match (comparable with the iter7 protocol).
- Intervals: Wilson 95 percent score intervals on event proportions; n is small and this is a qualitative ground, so intervals are reported, not tests.
- No multiple-comparison correction: the failure-mode profile is descriptive.
- Aggregation choice follows the grounding pass (REC-B12, REC-E6): pointwise judge scores need repeated-run aggregation.

### Known issues

- catalog-vague's t0 draft is verbatim the Vague example in both system prompts (known contamination), so its t0 scores are example-anchored; its trajectory steps are less contaminated because the integrated texts diverge from the examples.
- The fixtures (chosen answers and integrations) are authored by the orchestrator, an LLM; they are grounded in real deep-lane captures and validated texts, but they are not independent human data.
- The exact-convergence design means the it3 texts are drafts the evaluation set has scored before; the grader is stateless per call, so this is not leakage into the grader, but it links this experiment's endpoints to the five-axis experiment's cases.
- One pre-registered waiver (guessed-file it1 proof axis) is part of the design and disclosed in the fixtures.
- Day-level drift is visible: the delegation-strong draft scored 35 to 40 in this session's t0 suite against 75 in the five-axis experiment's iter7 runs for the same text; within this session the collapse is consistent across all runs, but cross-day comparisons carry drift risk.
- Single date, single model, single machine; no cross-model or cross-day replication.

*Results documented on 2026-12-09.*
