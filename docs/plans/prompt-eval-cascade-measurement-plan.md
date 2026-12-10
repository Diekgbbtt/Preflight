# Measurement plan: the layered product rubric (v3) versus the recorded baselines

Written before any measurement run, per the pre-registration discipline.
Protocol skills: measure-experiment-results (report template), statistical-testing, estimate-sample-size, falsifiability-audit.
The standing harness reference is Appendix B of `docs/prompts/next-ticket-cascade.md`; bundles rebuild after every source change into the session temp directory.

## Experiment summary

The treatment is the product quick lane on the layered rubric (v3): six details, three tops, the 25/50/25 weighted total, the count cross-check, and the attribute-label emission.
The controls are the recorded baselines in `docs/measurements/grader-pathology-2026-12-09/`: the v2 flat suite (`out-t0-base.json`, `out-base.json`) and the v3h research suite through fix cycle 2 (`out-t0-v3hfix2.json`, `out-v3hfix2.json`).
The deep lane changed (deep-v7), so a fresh deep capture feeds the trajectory integrations; the previous capture is backed up before the re-capture.

## Hypothesis

The layered product rubric keeps the v3h research suite's measured quality (t0 correctness at or above the v2 counterpart on all three tops; trajectories saturating exactly; the send gate reachable) while the attribute-label emission and the count cross-check add auditability without rejecting valid replies at a rate that breaks the lane.

## Pre-registered thresholds

Correctness (t0, 15 cases x 3 runs, tolerance 5, worst-run truth match at 2 of 3 tops):
1. Each top's correct-median rate is at least its v3hfix2 counterpart (context 1.00, changeReq 1.00, successCriterions 1.00 on all-15).
2. No top's correct-median rate falls below its v2 counterpart (context 0.91, changeReq 1.00, successCriterions 0.64); a fall below the v2 level is a regression finding, not a gate failure, and is reported as such.

Trajectories (8 fixtures, depths 3-5, 3 runs per state):
3. Stagnation, scored stuck-below-target and plateau-adjusted, stays below 0.44.
4. The inversion rate stays at or below 0.045 (the v3hfix2 level).
5. The integrity violation rate stays at or below 0.059.
6. Saturation: mean matched proportion at the final state is at least 0.65, with 1.00 the v3hfix2 reference.
7. The delegation pair stays clean: delegation-strong's t0 changeReq within one step of its truth; guessed-file iteration 3 with no inversion and no integrity violation.

The falsification gate (the ticket's pre-ship requirement), on the existing test cases:
8. The cross-check reject rate over all scored runs is at most 0.05: ship.
9. Between 0.05 and 0.15: adjust before shipping (loosen the label-free anchor sets or the one-step tolerance), then re-measure.
10. Above 0.15: the gate rejects shipping; stop and report.
11. The flag rate is reported and audited, not gated; flags keep the score.

The attribute-accuracy proxy metric (the dormant metric, first activation, descriptive):
12. Mean per-top drift between the reported integer and the count-derived band is at most 5 (one step).
13. The within-one-step share per top is at least 0.80.

Latency guardrail (operator-accepted in the Phase B interview):
14. Median quick-call latency at or below 20 seconds, p90 at or below 30 seconds, on haiku, thinking effort medium.

Standing regression gates (must hold before any suite runs):
15. The collapse probe reports 0 of 3 all-zero on the edit-vague it1 text.
16. The proof probe reports successCriterions 20 on the guessed text.

## Refutation conditions

- R1: the reject rate exceeds 0.15 - the falsification gate rejects shipping; stop, report, adjust.
- R2: any all-zero reply in the t0 or trajectory runs on the collapse text - the collapse returned; stop the affected suite and diagnose.
- R3: mean label drift above 10 (two steps) on any top - the label emission is systematically misaligned with the integers; adjust before shipping.
- R4: a non-targeted top decreasing by more than 1 step in a trajectory step (FM-D integrity) - a violation, counted and reported.
- R5: the quick benchmark's after-median exceeds the pre-registered latency guardrail - reported as a guardrail failure with the owner's latency decision re-opened.

A pronounced total contradiction of the hypothesis is a stop under the KILL rule: report and halt.

## Sample size and power

The suite sizes are fixed by the standing design: 15 t0 cases x 3 runs = 45 scored runs; 8 trajectories of 4-5 states x 3 runs = about 96 scored runs; the delegation pair rides both suites.
At n = 45 a Wilson 95 percent interval on a rate near 1.00 spans about 0.84 to 1.00, so a drop to 0.90 is detectable; the falsification gate's thresholds (0.05, 0.15) are coarse enough for n = 45 to decide.
Single-model, single-day, single-machine: no cross-model or cross-day replication, disclosed as in the prior suites.

## Within a cycle

Report only: nothing changes between the declared fixes and the re-measurement.
Deltas use per-top medians of 3 identical calls; the t0 gate uses the worst-run truth match at 2 of 3 tops.
A non-targeted top decreasing by more than 1 step is an integrity violation.
Plateau-at-target zeros are excluded from the raw stagnation rate; the stuck-below-target reading is the gated one.

## Execution order

1. Rebuild both bundles; verify the layered prompt marker sentences in the bundle before any suite.
2. Run the two standing regression gates (15, 16); a failure stops everything.
3. Back up the existing deep capture; capture a fresh deep channel for the product deep lane.
4. The t0 suite (45 live calls) with the reject-rate and proxy metrics.
5. The trajectory suite with the fresh captures.
6. The quick benchmark (latency guardrail).
7. The results document per the measure-experiment-results template, with the falsification gate verdict and the owner sign-off request.
