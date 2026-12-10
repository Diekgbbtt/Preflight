---
artifact: experiment-results
version: "1.0"
created: 2026-12-10
status: in-progress
---

# Experiment results: the layered product rubric (v3) versus the recorded baselines

## Summary

| Attribute | Value |
|---|---|
| **Experiment ID** | prompt-eval-cascade-2026-12-10 |
| **Experiment name** | Does the product quick lane on the layered rubric keep the v3h suite's measured quality while the attribute-label emission and the count cross-check add auditability without rejecting valid replies? |
| **Status** | In progress: t0 complete, trajectories running |
| **Duration** | 2026-12-10 (same-day treatment; controls are the recorded v2 and v3hfix2 baselines) |
| **Traffic allocation** | Not applicable: grader-structure comparison on fixture-driven cases |
| **Total sample size** | t0: 45 scored runs (15 cases x 3); trajectories: 8 fixtures x 3-5 states x 3 runs; plus the standing regression probes and the quick benchmark |
| **Runner** | Live Claude CLI, haiku, thinking effort medium, production-like settings |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design doc** | docs/plans/prompt-eval-cascade-measurement-plan.md (pre-registered thresholds and refutation conditions) |
| **Raw data** | docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json; controls in docs/measurements/grader-pathology-2026-12-09/ |

## Hypothesis recap

**Original hypothesis (owner, via the ticket):**

> The layered model with extensive leaf-attribute enums, judged for presence with synonyms, keeps the measured quality the v3h research suite reached and unlocks the dormant attribute-accuracy proxy metric; the count cross-check adds a structured verifier whose reject rate stays low enough to ship.

**Success criteria (pre-registered in the measurement plan):**

- Each top's correct-median rate at least its v3hfix2 counterpart (1.00 / 1.00 / 1.00 on all-15).
- No top below its v2 counterpart (0.91 / 1.00 / 0.64).
- Trajectories: plateau-adjusted stagnation below 0.44; inversion at most 0.045; integrity violations at most 0.059; saturation mean matched at least 0.65; the delegation pair clean.
- The falsification gate: the cross-check reject rate at most 0.05 to ship, 0.05 to 0.15 adjust, above 0.15 stop.
- The proxy metric: mean per-top drift at most 5; the within-one-step share at least 0.80.
- The latency guardrail: median at most 20 seconds, p90 at most 30 seconds.
- The standing regression gates hold before any suite.

## Results

### Standing regression gates (thresholds 15 and 16)

| Gate | Result | Status |
|---|---|---|
| Collapse probe (edit-vague it1, 3 runs) | all-zero 0/3; totals 60, 60, 60 (v3h system) | Pass |
| Proof probe (guessed, 2 runs) | successCriterions 20 both runs (v3h system) | Pass |

### Primary metric: t0 per-top correctness, treatment versus the recorded baselines

| Top | v2 correct (all-11) | v3hfix2 correct (all-15) | v3 product (all-15) | Verdict against the plan |
|---|---|---|---|---|
| context | 0.91 | 1.00 | **1.00** (worst-run 0.93) | Pass |
| changeReq | 1.00 | 1.00 | **1.00** (worst-run 0.93) | Pass |
| successCriterions | 0.64 | 1.00 | **0.87** (worst-run 0.67) | Below the v3hfix2 reference; above the v2 bar |

Pools: ambiguous pool (12) context 1.00, changeReq 1.00, proof 0.83; weak (3) all 1.00; mid (5) proof 0.60; strong (3) all 1.00.

The two proof misses, both on mid drafts: catalog-mid scored proof 0 against truth 15 on two of three runs (one run rejected by the cross-check), and fewshot-rewrite scored 5 against truth 15. Every other case matched every top within tolerance on the median.

Directional notes: context leans over by one step on 7 of 15 cases (the extended leaf classes count generously); changeReq leans under by exactly one step on 6 mid and strong cases, all of them the footprint-closure ground against truth 20 - the same under-detection the v3h suite localized mid-trajectory.

### The falsification gate (thresholds 8 to 10)

| Metric | Value |
|---|---|
| Scored runs | 45 |
| Cross-check rejections | 1 (catalog-mid proof: reported 5 against a count-derived 15) |
| Malformed | 0 |
| **Cross-check reject rate** | **0.022** |
| Verdict | **Ship zone (at most 0.05)** |

The single rejection is the cross-check doing its job: the model reported the label-free "instructions only" anchor while its own labels counted a countable proof leaf - a two-step disagreement, rejected rather than scored.

### The attribute-accuracy proxy metric (thresholds 12 and 13), first activation

| Top | Mean drift | Within one step |
|---|---|---|
| context | 0.23 | 1.00 |
| changeReq | 1.48 | 1.00 |
| successCriterions | 1.14 | 1.00 |

All valid runs sit within one step of their count-derived bands on every top. The one-step flags, recovered from the persisted drifts and now measured natively: 22 of 44 valid runs carry at least one flag (context 2, changeReq 13, successCriterions 10) - the judgment anchors (footprint closure, named-test credit) surfacing as audited one-step disagreements, exactly the designed behaviour of the flag tier.

### Guardrail metrics

| Guardrail | Result | Threshold | Status |
|---|---|---|---|
| Median quick-call latency | 12.2 s | at most 20 s | Pass |
| p90 latency | 16.6 s | at most 30 s | Pass |
| Cost of the t0 suite | 0.055 USD | - | Noted |
| Parse errors | 0 of 45 | - | Pass |

## Segment analysis

(to be completed with the trajectory results)

## Learnings

(to be completed after the trajectories)

## Recommendation

(pending the trajectories and the falsification gate verdict)

## Appendix

### Raw data

- Treatment: docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json, out-product.json (pending), deep-capture.json (fresh, deep-v7), deep-capture-v5-backup.json (the superseded capture).
- Controls: docs/measurements/grader-pathology-2026-12-09/out-t0-base.json, out-base.json, out-t0-v3hfix2.json, out-v3hfix2.json.

### Statistical methodology

- Estimator: per-case per-top median over 3 identical calls; correctness = within plus or minus 5 of the v3h top truth; the t0 gate uses the worst-run match at 2 of 3 tops.
- Intervals: Wilson 95 percent on proportions; n is small, this is qualitative ground, as in the prior suites.
- The falsification gate's reject rate is a rate over 45 scored runs; its decision thresholds (0.05, 0.15) are coarse enough for this n.
- Single day, single model, single machine; no cross-model or cross-day replication, disclosed.

### Known issues

- The flag-count wiring shipped after the t0 run: the run's JSON lacks the native cross-check field, so the t0 flag count was recovered from the persisted drifts (flag = a drift of exactly 5). The trajectory run reports it natively.
- The v3h top truths are reused unchanged for the product profile; the re-derivation duty (the three risen mid-case truths under the extended grounds) is still open and is measured as-is, disclosed.
- The proof top's two misses sit on mid drafts; the named-test credit and the footprint-closure judgment are the two anchors to watch.
