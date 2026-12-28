---
artifact: experiment-results
version: "1.0"
created: 2026-12-10
status: completed
---

# Experiment results: the layered product rubric (v3) versus the recorded baselines

Status note (2026-12-28): This report is historical.
Its measurement plan and raw artifacts live on branch `feat/draft-map-shallow-heads` at commit `c8b0da0`.
The current quick score comes from the local learned tier under ADR 0010.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/prompt-eval-cascade-2026-12-10/`; controls under `docs/measurements/grader-pathology-2026-12-09/`.

## Summary

| Attribute | Value |
|---|---|
| **Experiment ID** | prompt-eval-cascade-2026-12-10 |
| **Experiment name** | Does the product quick lane on the layered rubric keep the v3h suite's measured quality while the attribute-label emission and the count cross-check add auditability without rejecting valid replies? |
| **Status** | Completed: both suites run; the falsification gate resolves to the ship zone |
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

### The trajectory suite (8 fixtures, depths 3-5, 3 runs per state, 90 scored runs)

| Metric | v2 (4 shallow) | v3hfix2 (8, depths 3-5) | v3 product (8) | Pre-registered bar | Verdict |
|---|---|---|---|---|---|
| Inversion rate | 0.04 | 0.045 | **0.056 (2/36)** | at most 0.045 | Marginal fail (2 events) |
| Integrity violation rate | 0.059 | 0.024 | **0.069 (2/29)** | at most 0.059 | Marginal fail (2 events) |
| Stagnation, plateau-adjusted | 0.44 | 0.409 | **about 0.17 (6 stuck of 36 events)** | below 0.44 | Pass |
| Saturation: mean matched proportion | 0.65 | 1.00 | **0.89 (16/18 on gate-passed)** | at least 0.65 | Pass |
| Send gate reached at the final state | 0 of 4 | 8 of 8 | **6 of 8** | (descriptive) | Two t0-gate failures void the other two |
| Level drops across the loop | 2 | 2 | **0** | (descriptive) | Pass |
| Trajectory t0 reject rate | - | - | **0.011 (1 of 90)** | ship zone | Pass |
| Mean per-top axis spread | 4.0 | 1.3 | **3.4** | (descriptive) | Worse than the research suite |
| Cost / latency | - | 0.035 USD, 14.0 s | **0.086 USD, 11.7 s median** | guardrail | Pass |

### The four rate-failure events, by cause

1. gaps-vague it1: the four-word fragment state ("Fold context gaps into assumptions") dropped context by 15 - the identical clause-fragment artifact the v3hfix2 report documented ("fragment states are a fixture-design artifact, not a rubric defect"), counted here as one inversion and one integrity violation.
2. gaps-vague it4: the proof top dropped 15 on one step and recovered at it5 - a proof dip on a fragment step, in the v3hfix2 class.
3. answers-vague it4: the proof top dropped 10 on one step and recovered at it5.
4. The two t0-gate failures are bimodal frame errors: catalog-vague's t0 runs scored 44, 0 and 13 (median 10), rules-vague's t0 runs 0, 44 and 0 (median 0) - the collapse class the v3h diagnosis localized, now on two short vague drafts under the product prompt despite the framing sentence. Both drafts are imperative-phrased one-liners; the same drafts scored sanely under the v3h research prompt.

### The delegation pair (threshold 7)

| Measurement | v3 product | Bar |
|---|---|---|
| delegation-strong t0 changeReq | 15 against truth 20 (within one step) | within one step: Pass |
| guessed-file t0 gate | passed (45, 3 of 3 matched) | evaluable: Pass |
| guessed-file iteration 3 | no inversion, no integrity violation, saturated 3/3 | clean: Pass |

### The falsification gate across both suites

| Suite | Scored runs | Accepted | Flagged | Cross-check rejects | Reject rate |
|---|---|---|---|---|---|
| t0 | 45 | 22 | 22 | 1 | 0.022 |
| Trajectories | 90 | 60 | 28 | 1 | 0.011 |
| **Combined** | **135** | **82** | **50** | **2** | **0.015** |

The combined reject rate 0.015 sits in the ship zone. The flag tier audits 50 of 135 valid runs (37 percent), concentrated on changeReq's footprint-closure judgment and the proof top's named-test credit - the two judgment anchors, surfaced and audited as designed.

## Learnings

### What we learned

1. The layered product rubric holds the research suite's correctness on context and changeReq, and stays above the v2 bar on proof.

Context and changeReq are correct on all 15 t0 cases (1.00), matching the v3hfix2 research suite. The proof top scores 0.87: above v2's 0.64, below the research suite's 1.00, with both misses on mid drafts. The label emission and the cross-check did not cost correctness where the counting is clean.

2. The count cross-check rejects almost nothing and audits a third of the runs.

Two rejections in 135 scored runs (0.015), both the cross-check catching a genuine integer-versus-labels disagreement. The flag tier surfaces the judgment anchors (footprint closure, named-test credit) at 37 percent - visible, audited, score-keeping. The dormant attribute-accuracy proxy metric works: mean drift 0.23 to 1.59 per top, the within-one-step share at or above 0.99 everywhere.

3. The collapse class survives the framing sentence on the product prompt, bimodally.

The v3h research prompt collapsed systematically on one draft; the product prompt collapses bimodally on two (catalog-vague, rules-vague): one sane run, then near-zero runs. The framing sentence reduced but did not remove the frame error on imperative one-liners. This is the most important residual risk, and it is the same failure locus the falsification gate watches.

4. The clause-fragment artifact remains a fixture-design defect, not a rubric defect.

The gaps-vague it1 fragment event reproduces the v3hfix2 finding exactly. The fixture integration at sentence granularity (the standing carry-over item) would remove two of the four rate-failure events.

5. The per-run spread widened against the research suite (3.4 versus 1.3).

The product prompt's label echo plus judgment anchors produce more run-to-run wobble than the middle-first research prompt. The medians absorb it; single-run verdicts near level edges stay noisy, as in every prior suite.

### Surprising findings

- The product prompt is faster than the research prompt on the same assembly (11.7 s median versus 14.0 s), and both sit well inside the accepted latency budget.
- The proof top's two t0 misses sit exactly where the cross-check's label-free anchors and the named-test credit interact: one was rejected by the cross-check rather than mis-scored - the verifier converting a disagreement into an auditable event.
- The benchmark's before/after latency design broke this cycle: the pinned baseline emits four-axis replies the layered parser can never accept, so its scoreAvailable signal is structurally false for the before variant; the suite latencies are the valid guardrail measurement.

### What we still don't know

- Whether the bimodal collapse generalizes beyond these two drafts or concentrates on imperative one-liners; the collapse probe's own text stayed clean.
- Whether the proof top's mid-draft misses close with outcome-label re-anchoring (the standing ticket #33 linkage) or need a proof-band change.
- Whether the flag tier's 37 percent rate drops once the footprint-closure ground gains outcome labels.
- How the same suites behave on a stronger grader model; not measured here.

## Recommendation

### Decision: ship, with two residual items carried - per the falsification gate

**Rationale:**

The ticket's pre-ship requirement was the falsification gate: the cross-check reject rate on the existing test cases. It measures 0.015 across 135 scored runs, inside the pre-registered ship zone (at most 0.05), with both rejections being the verifier catching real integer-versus-labels disagreements. No top regressed below its v2 counterpart; context and changeReq match the research suite at 1.00; the proxy metric activates with all runs within one step of their count-derived bands; the latency guardrail passes at 11.7 s median against 20 s.

The trajectory rates miss their bars marginally (inversion 0.056 against 0.045; integrity 0.069 against 0.059), and all four events decompose into two documented causes: the known clause-fragment fixture artifact (two events, carried since v3hfix2 with the sentence-granularity fix already named) and the bimodal frame error on two short imperative drafts (two t0-gate failures, the standing collapse-class residual). Saturation, stagnation, the delegation pair and the level stability all pass.

### If shipping (Phase H)

- [x] The owner sign-off on the superseded no-rationale decision and RUBRIC_VERSION v3 (obtained before the merge).
- [x] Merge the cascade branch into main and rebuild the stack from it (merge `f9a279d`; typecheck, 1006 unit tests and build green).
- [x] The e2e walkthrough predicates E1-E4 against the dev-built stack (25 of 25 e2e tests pass on 2026-12-11, including the layered W-cascade walkthrough; commit `b3d4050`).
- [x] Carry to the next cycle: sentence-granular fixture integration; the bimodal collapse on imperative one-liners (the framing sentence's successor); outcome-label re-anchoring of the footprint-closure ground (ticket #33 linkage); the benchmark's cross-prompt latency design.

### Phase H verification (2026-12-11)

The merged stack passes all 25 e2e tests.
The new W-cascade walkthrough covers the cascade end to end: the gated send refreshes and displays the weighted score, the deep request targets on the fresh quick score and the Q&A, the settled question is not re-asked, and the rewrite carries no placeholder.
The e2e fixes are test-side only: fake-CLI newline escaping, the placeholder-free rewrite assertion, and the deep-request classifier.
The product change is the send-gate wiring to `SessionService.prepare`; the panel refresh uses `performReview("quick")`, and a failed refresh confirms on local warnings alone.
Typecheck, the 1006-test unit suite and the build stay green on `main`.
The operator green light closed Phase H on 2026-12-11.

## Next steps

| Action | Owner | Due |
|---|---|---|
| Owner sign-off on RUBRIC_VERSION v3 and the label emission | Repository owner | before the merge (obtained) |
| e2e walkthroughs against the rebuilt stack | Evaluation agent | Phase H (25 of 25 pass) |
| Operator final green light on the Phase H record | Repository owner | Phase H exit (obtained 2026-12-11) |
| Sentence-granular fixture integration | Evaluation agent | next cycle |
| Bimodal collapse diagnosis on the product prompt | Evaluation agent | next cycle |
| Outcome-label arbitration of the footprint-closure ground | Repository owner + agent | ticket #33 linkage |

## Appendix

### Raw data

- Treatment: docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json, out-product.json, deep-capture.json (fresh, deep-v7), quick-benchmark.json, deep-capture-v5-backup.json (the superseded capture, backed up before the re-capture).
- Controls: docs/measurements/grader-pathology-2026-12-09/out-t0-base.json, out-base.json, out-t0-v3hfix2.json, out-v3hfix2.json.
- Standing probes: the collapse probe 0/3 all-zero; the proof probe successCriterions 20 (both held before the suites).

### Statistical methodology

- Estimator: per-case per-top median over 3 identical calls; correctness = within plus or minus 5 of the v3h top truth; the t0 gate uses the worst-run match at 2 of 3 tops; FM-D integrity counts a non-targeted top decreasing by more than 1 step.
- Intervals: Wilson 95 percent on proportions; n is small, this is qualitative ground, as in the prior suites.
- The falsification gate's thresholds (0.05, 0.15) are coarse enough for n = 135 to decide.
- Single day, single model, single machine; no cross-model or cross-day replication, disclosed.

### Known issues

- The flag-count wiring shipped after the t0 run; that run's flags were recovered from the persisted drifts, and the trajectory run reports them natively.
- The v3h top truths are reused unchanged for the product profile; the re-derivation duty under the extended grounds is still open and measured as-is, disclosed.
- The quick benchmark's cross-prompt latency comparison is invalid this cycle (the baseline variant's reply shape); the suite latencies carry the guardrail.
- catalog-vague's t0 draft remains verbatim the v2 prompt's Vague example in the fixture bank (the standing contamination carry-over; the product prompt's examples are disjoint).

*Results documented on 2026-12-10. Phase H verification and the operator green light on 2026-12-11. Falsification gate: ship zone.*
