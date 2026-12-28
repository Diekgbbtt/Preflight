---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: TypeSafe reconciled truth, repeated runs and whole-draft calibration

Intermediary measurement artifacts: branch `feat/draft-map-reconciled-eval` at commit `b14f68e`, under `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/` and `prototype/draft-map/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | draft-map-typesafe-reconciled-2026-12-23 |
| **Experiment Name** | TypeSafe draft-map with reconciled truth, median-of-3 aggregation and whole-draft calibration |
| **Status** | Completed; fixed-0.7 passes the primary 11-case gate after reconciliation and median-of-3; both calibrated variants fail |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired within fixture: recorded product baseline versus fixed-0.7 40-question, calibrated-40 and calibrated-47 arms |
| **Total Sample Size** | 1,355 whole-draft calibration drafts, 2,710 calibration calls, 2 probe calls, 243 gate calls (3 repeats x 3 arms x 27 drafts), 8 study-kit drafts, 11 validated and 4 self-derived cascade cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/draft-map/typesafe-reconciled-plan.md`, `prototype/draft-map/eval/fixtures/reconciled-cascade-truth.json` and `prototype/draft-map/eval/fixtures/gold.json` |
| **Raw data** | `prototype/draft-map/eval/results/whole-draft-fixed-40-results.json`, `whole-draft-calibrated-40-results.json`, `whole-draft-calibrated-47-results.json`, `whole-draft-calibrated-policy.json`, `whole-draft-calibration-probabilities.json`, `whole-draft-calibration-probe.json`; gate and policy copies are in `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/` |

The provider step was live on `jev-1.16.0`.
Consumer steps remain mocked with the existing fixtures.
No generative consumer calls were made and no package dependency was added.
The prototype remains throwaway and out of production.

This iteration fixed four audit findings before the gate run:

- `gold.json` version 1.1 moves `A-partial` `Worked example` from `taskContext` to `functional`.
  The fixture now validates that every gold label sits in its own rubric bucket.
- The vague-draft standard gives `A-vague` and `B-vague` `What changes there` in `target`, so both have changeReq 10.
- Cascade top truths are reconciled to the `deriveTops` codomain: `guessed-file` context 5 becomes 10 and `rules-benchmark` successCriterions 10 becomes 15.
  The 11 independently validated cases are the primary score pool; the 4 self-derived vague cases are reported separately.
- Each gate arm runs 3 live repeats per draft.
  Score accuracy uses per-top medians across runs; leaf evidence uses per-leaf median probabilities across runs.
  The recorded product baseline keeps its per-case median and is rescored against the reconciled truth.

## Hypothesis Recap

**Original Hypothesis:**

> After fixing the gold label, reconciling the vague-draft and truth-band standards, matching repeated-run aggregation and calibrating on a whole-draft corpus, the TypeSafe draft-map path can match or beat the current product baseline on the four-criterion gate.

**Success Criteria:**

- Quick suggestions relevance matches or beats baseline on precision@3 and recall@3.
- Quick score accuracy matches or beats baseline on top-pair accuracy and weighted-score MAE on the primary 11-case reconciled truth pool.
- Deep-review question accuracy matches or beats baseline on precision@3 and recall@3.
- Improved-prompt specificity delta matches or beats baseline.
- Error-injection stress stays within 20 percent relative degradation on all primary metrics.
- Trigger simulation has zero stale deliveries.
- Gate passes only when every criterion above passes.

## Results

### Primary Metric: Quick suggestions relevance

Suite: 8 study-kit drafts with the reconciled gold labels.
Baseline is current `core/src/analyze.ts` `analyzeRules()` findings and questions.
Treatment is the draft-map top-3 ranked missing leaves.
Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control (product baseline) | 33.33% | 11.49% | 8 / 24 | 16.67 - 50.00% | 6.26 - 16.53% |
| Fixed-0.7 40-question | 100.00% | 42.75% | 24 / 24 | 100.00 - 100.00% | 30.29 - 57.33% |
| Variant A: calibrated 40 | 95.83% | 41.79% | 23 / 24 | 87.50 - 100.00% | 28.37 - 56.37% |
| Variant B: calibrated 47 | 95.83% | 41.79% | 23 / 24 | 87.50 - 100.00% | 28.37 - 56.37% |

Observed difference from baseline: fixed-0.7 is +66.67 points precision@3 and +31.26 points recall@3.
Both calibrated variants are +62.50 points precision@3 and +30.30 points recall@3.
All three arms pass this criterion.

Interpretation: fixed-0.7 fills all 24 slots with gold gaps.
The calibrated variants lose one slot on `B-vague`, whose top-3 list includes already-present `Capability`.
The suggestion metric remains saturated and fixture-dependent.

### Primary Metric: Quick score accuracy

Suite: the first table is the primary pool of 11 independently validated cascade cases scored against reconciled truth.
Baseline is the recorded product quick-lane per-case median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`.
Treatment tops are per-top medians over 3 live repeats per draft.

| Variant | Top-pair accuracy | Correct pairs | 95% Wilson CI | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---|---:|---:|
| Control (product baseline) | 93.94% | 31 / 33 | 80.39 - 98.32% | 0.455 | 9.82 |
| Fixed-0.7 40-question | 93.94% | 31 / 33 | 80.39 - 98.32% | 0.424 | 8.91 |
| Variant A: calibrated 40 | 78.79% | 26 / 33 | 62.25 - 89.32% | 0.636 | 15.36 |
| Variant B: calibrated 47 | 78.79% | 26 / 33 | 62.25 - 89.32% | 0.667 | 15.91 |

Fixed-0.7 passes this criterion with tied top-pair accuracy and lower weighted-score MAE.
Both calibrated variants fail.

| Top | Control correct | Fixed correct / signed delta | Variant A correct / signed delta | Variant B correct / signed delta |
|---|---:|---:|---:|---:|
| context | 11 / 11 | 11 / 11, +1.36 | 9 / 11, -2.73 | 9 / 11, -2.27 |
| changeReq | 11 / 11 | 10 / 11, -1.82 | 7 / 11, -4.55 | 7 / 11, -4.55 |
| successCriterions | 9 / 11 | 10 / 11, +2.27 | 10 / 11, -0.45 | 10 / 11, -0.45 |

Secondary score pools:

| Pool | Baseline | Fixed-0.7 | Variant A | Variant B |
|---|---:|---:|---:|---:|
| Validated 11 top-pair / MAE | 93.94% (31 / 33) / 9.82 | 93.94% (31 / 33) / 8.91 | 78.79% (26 / 33) / 15.36 | 78.79% (26 / 33) / 15.91 |
| Self-derived 4 top-pair / MAE | 100.00% (12 / 12) / 4.75 | 75.00% (9 / 12) / 12.75 | 58.33% (7 / 12) / 22.25 | 58.33% (7 / 12) / 22.25 |
| All 15 top-pair / MAE | 95.56% (43 / 45) / 8.47 | 88.89% (40 / 45) / 9.93 | 73.33% (33 / 45) / 17.20 | 73.33% (33 / 45) / 17.60 |

Interpretation: fixed-0.7 on the primary validated pool ties the baseline top-pair accuracy and improves MAE.
It still underperforms baseline on the 4 self-derived vague cases and on the all-15 pool.
The calibrated variants fail on every pool.

Repeat sensitivity on the primary pool:

| Arm | Run 1 top-pair | Run 2 top-pair | Run 3 top-pair | Median top-pair | Run MAE range | All-15 run top-pair range |
|---|---:|---:|---:|---:|---|---|
| Fixed-0.7 40-question | 93.94% (31 / 33) | 90.91% (30 / 33) | 90.91% (30 / 33) | 93.94% | 8.91 - 10.09 | 84.44 - 86.67% |
| Variant A: calibrated 40 | 78.79% (26 / 33) | 78.79% (26 / 33) | 78.79% (26 / 33) | 78.79% | 15.36 - 17.64 | 73.33% all runs |
| Variant B: calibrated 47 | 78.79% (26 / 33) | 78.79% (26 / 33) | 78.79% (26 / 33) | 78.79% | 15.36 - 15.91 | 73.33% all runs |

The fixed-0.7 pass depends on median aggregation: its single-run primary accuracy is 90.91% or 93.94%.
The calibrated variants are stable at 78.79% across all three runs.

Study-kit 8-draft gold score block:

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Fixed-0.7 40-question | 100.00% | 24 / 24 | 0.042 | 1.50 |
| Variant A: calibrated 40 | 95.83% | 23 / 24 | 0.208 | 5.75 |
| Variant B: calibrated 47 | 95.83% | 23 / 24 | 0.250 | 6.63 |

The calibrated variants' only over-tolerance miss is `B-vague` changeReq (gold 10, predicted 0).
`A-vague` now matches after the vague-draft gold correction.

Cells over 5 points on the primary 11-case pool:

| Case | Top | Truth | Fixed | Variant A | Variant B |
|---|---|---:|---:|---:|---:|
| edit-vague | context | 10 | 15 | 0 | 0 |
| edit-vague | changeReq | 10 | 10 | 0 | 0 |
| edit-vague | successCriterions | 0 | 15 | 0 | 0 |
| edit-strong | changeReq | 20 | 15 | 10 | 10 |
| rules-benchmark | context | 20 | 20 | 10 | 10 |
| rules-benchmark | changeReq | 20 | 15 | 10 | 10 |
| fewshot-rewrite | changeReq | 20 | 10 | 10 | 10 |
| fewshot-rewrite | successCriterions | 15 | 15 | 0 | 0 |

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start`, `B-start`), 3 questions each.
Baseline targets come from the recorded questions.
Treatment questions are mock questions generated from draft-map top-3 missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Fixed-0.7 40-question | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Variant A: calibrated 40 | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Variant B: calibrated 47 | 100.00% | 35.42% | 6 / 6 | 0.00% |

All three arms pass with the same three consequent-leaf targets for both partial drafts.
Forbidden-target rate is zero.
The mocked question generator still does not distinguish better leaf maps.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`).
Baseline is the recorded QA enhanced prompt.
Treatment is a mock improvement that appends the seeded answer paragraph when the draft map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta |
|---|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 |
| Fixed-0.7 40-question | +0.20 | +0.20 | +0.20 |
| Variant A: calibrated 40 | +0.20 | +0.20 | +0.20 |
| Variant B: calibrated 47 | +0.20 | +0.20 | +0.20 |

All three arms pass only by tying baseline.
The mock rewrite fires on any non-empty missing list.

### Secondary Metrics

Whole-draft calibration corpus:

| Item | Value |
|---|---:|
| Source | `feat/draft-map-shallow-heads` commit `f38f109`, corpus v2.0 |
| Source sha256 | `7b2411b2d6b9497bb7a48c93e561aa05fa64d62f3f31dde3928d7c85a45f68b4` |
| Calibration rows in source | 1,625 |
| Assembled whole drafts | 1,355 |
| Single-part / multi-part drafts | 1,290 / 65 |
| Domains | 5, 271 drafts each |
| Origins | 630 directive, 600 leaf-realistic, 65 scenario-part, 60 vague-negative |
| Leaf positive support | 15 to 486 drafts per leaf |
| Leaf negative support | at least 869 drafts per leaf |
| Fixture overlap | 0 exact, 0 normalized |
| Average gold leaves per draft | 2.27 (5.69% density) |
| Study-kit gold density | 27.5% (11.0 leaves per draft) |

Calibrated thresholds and in-sample calibration metrics:

| Policy | Precision | Recall | F1 | TP | FP | FN |
|---|---:|---:|---:|---:|---:|---:|
| Fixed 0.70 on whole-draft probabilities | 35.80% | 89.20% | 51.09% | 2,749 | 4,930 | 333 |
| Variant A leaf thresholds | 50.91% | 89.65% | 64.94% | 2,763 | 2,664 | 319 |
| Variant B leaf thresholds, no gate | 50.82% | 90.17% | 65.01% | 2,779 | 2,689 | 303 |
| Variant B leaf thresholds plus gate | 51.92% | 89.03% | 65.59% | 2,744 | 2,541 | 338 |

| Item | Value |
|---|---:|
| Grid | 0.05 to 0.95 in steps of 0.05 |
| Leaf thresholds 40 range / median | 0.30 to 0.95 / 0.95 |
| Leaf thresholds 40 at 0.95 | 25 of 40 |
| Leaf thresholds 47 range / median | 0.25 to 0.95 / 0.95 |
| Leaf thresholds 47 at 0.95 | 24 of 40 |
| Applicability thresholds | systemContext 0.30, taskContext 0.95, functional 0.20, nonFunctional 0.80, target 0.95, consequents 0.95, successCriterions 0.95 |
| Leaf fallbacks | 0 in both contracts |
| Applicability fallbacks | 0 |

Held-out study-kit leaf metrics against the reconciled 8-draft gold labels:

| Variant | Leaf micro precision | Leaf micro recall | Leaf micro F1 | TP / FP / FN | Detail presence accuracy |
|---|---:|---:|---:|---|---:|
| Fixed-0.7 40-question | 79.38% | 87.50% | 83.24% | 77 / 20 / 11 | 83.93% (47 / 56) |
| Variant A: calibrated 40 | 86.90% | 82.95% | 84.88% | 73 / 11 / 15 | 85.71% (48 / 56) |
| Variant B: calibrated 47 | 86.90% | 82.95% | 84.88% | 73 / 11 / 15 | 85.71% (48 / 56) |

Leaf counts by detail:

| Detail | Gold | Fixed TP / FP / FN | A TP / FP / FN | B TP / FP / FN |
|---|---:|---|---|---|
| systemContext | 12 | 9 / 0 / 3 | 9 / 0 / 3 | 9 / 0 / 3 |
| taskContext | 14 | 13 / 2 / 1 | 9 / 1 / 5 | 10 / 1 / 4 |
| functional | 28 | 23 / 3 / 5 | 23 / 4 / 5 | 23 / 4 / 5 |
| nonFunctional | 0 | 0 / 9 / 0 | 0 / 6 / 0 | 0 / 6 / 0 |
| target | 20 | 20 / 5 / 0 | 19 / 0 / 1 | 19 / 0 / 1 |
| consequents | 0 | 0 / 1 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| successCriterions | 14 | 12 / 0 / 2 | 13 / 0 / 1 | 12 / 0 / 2 |

QUICK_SYSTEM inspection examples:

| Variant | Leaf recall | Leaf precision |
|---|---:|---:|
| Fixed-0.7 40-question | 86.21% (25 / 29) | 53.19% (25 / 47) |
| Variant A: calibrated 40 | 68.97% (20 / 29) | 58.82% (20 / 34) |
| Variant B: calibrated 47 | 68.97% (20 / 29) | 57.14% (20 / 35) |

Other secondary rates:

| Metric | Value |
|---|---:|
| Suggestion duplicate rate | 0% |
| Suggestion malformed rate | 0% |
| Deep forbidden-target rate | 0% |

Provider and runtime measurements:

| Variant or phase | Calls | Failures | Input tokens | Output tokens | Mean latency | Standard cost | Promo cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| Probe (both contracts) | 2 | 0 | 21,924 | 2,281 | 362.5 ms | $0.000921 | $0.000460 |
| Calibration (both contracts) | 2,710 | 0 | 29,569,008 | 3,090,755 | 218.4 ms | $1.241898 | $0.620949 |
| Fixed-0.7 gate (40-question x 3) | 81 | 0 | 813,405 | 85,860 | 213.3 ms | $0.034163 | $0.017082 |
| Variant A gate (40-question x 3) | 81 | 0 | 813,405 | 85,860 | 217.4 ms | $0.034163 | $0.017082 |
| Variant B gate (47-question x 3) | 81 | 0 | 963,255 | 98,901 | 233.6 ms | $0.040457 | $0.020228 |
| Total this experiment | 2,955 | 0 | 32,180,997 | 3,363,657 | - | $1.351602 | $0.675801 |

The 47-question contract uses 149,850 more input tokens than the 40-question contract on its 81-call gate arm (18.42% more).

Complexity and lifecycle:

| Metric | Value |
|---|---:|
| Prototype package dependencies | 0 |
| `node_modules` size | 0 bytes |
| `draft-map.mjs` bytes | 13,784 |
| `typesafe.mjs` bytes | 14,316 |
| `run-eval.mjs` bytes | 38,319 |
| `whole-draft-calibrated-policy.json` bytes | 39,230 |
| Retained draft text after dispose | 0 |
| Retained leaf vectors after dispose | 0 |
| Provider disposed | true |
| Dispose blocks further runs | true |

### Guardrail Metrics

| Metric | Control | Fixed-0.7 | Variant A | Variant B | Threshold | Status |
|---|---:|---:|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.49% | 100.00% / 42.75% | 95.83% / 41.79% | 95.83% / 41.79% | Match or beat baseline | Pass all |
| Quick score primary top-pair accuracy and MAE | 93.94% / 9.82 | 93.94% / 8.91 | 78.79% / 15.36 | 78.79% / 15.91 | Match or beat baseline | Pass fixed; fail A and B |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 100.00% / 35.42% | 100.00% / 35.42% | 100.00% / 35.42% | Match or beat baseline | Pass all |
| Improved specificity delta | +0.20 | +0.20 | +0.20 | +0.20 | Match or beat baseline | Pass all, tied |
| Stress max relative drop | clean row | 9.72% | 8.70% | 8.70% | At most 20% per mode | Pass all |
| Trigger stale deliveries | 0 | 0 | 0 | 0 | Zero stale deliveries | Pass all |
| Trigger one-word negation edit | fresh | stale, no run scheduled | stale, no run scheduled | stale, no run scheduled | Recorded risk | Open risk |
| Engine dispose and retention | active | blocks runs, provider disposed, 0 retained | same | same | Lifecycle end | Pass all |
| Provider calls and failures | n/a | 81 calls, 0 failures | 81 calls, 0 failures | 81 calls, 0 failures | Fail closed | Pass all |
| Calibration provider calls and failures | n/a | 2,710 calls, 0 failures | same | same | Fail closed | Pass |
| Package dependencies | 0 | 0 | 0 | 0 | Recorded complexity | Pass |
| External API dependency | none local | TypeSafe HTTPS plus API key | same | same | Recorded risk | Risk observed |

Stress modes:

| Error mode | Rows | Fixed max relative drop | Variant A / B max relative drop | Status |
|---|---:|---:|---:|---|
| detail_swap | 24 | 0.00% | 0.00% | Pass |
| part_drop | 24 | 8.33% | 8.70% | Pass |
| threshold_noise | 24 | 9.72% | 7.25% | Pass |
| false_present | 24 | 7.31% | 5.18% | Pass |

Harness and fixture corrections included:
- Gold `Worked example` moved to its correct bucket and runtime bucket validation added.
- Reconciled truth overlay records the two snapped anchor bands and both case pools.
- Repeat aggregation uses per-top medians for scores and per-leaf median probabilities for maps.
- The prior weighted-score MAE triple count and hardcoded stale-delivery count remain fixed.

## Segment Analysis

### By task: quick suggestions

| Segment | Control precision / recall | Fixed precision / recall | Calibrated precision / recall |
|---|---:|---:|---:|
| Task A: shop search | 25.00% / 6.62% | 100.00% / 42.23% | 100.00% / 42.23% |
| Task B: account settings | 41.67% / 16.35% | 100.00% / 43.27% | 91.67% / 41.35% |

### By draft state: quick suggestions

| Segment | Control precision / recall | Fixed precision / recall | Calibrated precision / recall |
|---|---:|---:|---:|
| vague | 66.67% / 15.38% | 100.00% / 23.08% | 83.33% / 19.23% |
| partial | 33.33% / 11.81% | 100.00% / 35.42% | 100.00% / 35.42% |
| complete | 16.67% / 6.25% | 100.00% / 37.50% | 100.00% / 37.50% |
| enhanced | 16.67% / 12.50% | 100.00% / 75.00% | 100.00% / 75.00% |

### By cascade case pool: quick score

| Pool | Baseline top-pair | Fixed top-pair | Variant A top-pair | Variant B top-pair |
|---|---:|---:|---:|---:|
| Validated 11 (primary) | 93.94% | 93.94% | 78.79% | 78.79% |
| Self-derived 4 | 100.00% | 75.00% | 58.33% | 58.33% |
| All 15 | 95.56% | 88.89% | 73.33% | 73.33% |

### Segment Insights

The fixed-0.7 arm ties baseline on the validated 11-case pool and improves weighted MAE.
Its weakness is concentrated in the 4 self-derived vague cases and in `fewshot-rewrite` changeReq and `edit-vague` successCriterions.
The calibrated variants still under-score `context` and `changeReq` on validated mid and vague cases.

The whole-draft calibration corpus improved leaf precision and in-sample F1.
It still has only 5.69% leaf density against 27.5% in the study-kit gold drafts.
Thresholds still pile at 0.95: 25 of 40 for Variant A and 24 of 40 for Variant B.
Calibrated leaf precision rose, but study-kit recall fell from 87.50% to 82.95%, and cascade accuracy fell sharply.

Variant B adds applicability gating with low thresholds for `systemContext` and `functional` and high thresholds elsewhere.
It produces the same primary top-pair accuracy as Variant A with slightly worse MAE and 18.42% more input tokens on the gate.

## Visualization

Not applicable.
Tables and confidence intervals carry the result.

## Learnings

### What We Learned

1. **Reconciliation changes the gate comparison materially.**
   On the validated 11-case pool, the recorded baseline is 31 / 33 (93.94%) with MAE 9.82 under reconciled truth.
   The all-15 baseline is 43 / 45 (95.56%) with MAE 8.47.
   The prior report's 43 / 45 headline mixed two truth standards and the rejected gold label.

2. **Fixed-0.7 is the first arm to pass the primary gate.**
   Its median-of-3 tops tie baseline at 31 / 33 and lower MAE to 8.91.
   Its single-run primary accuracy is 30 / 33 or 31 / 33, so the pass depends on median aggregation.
   It still fails the secondary self-derived pool (9 / 12 against 12 / 12) and the all-15 pool (40 / 45 against 43 / 45).

3. **Whole-draft calibration still fails the gate.**
   In-sample leaf F1 rose from 51.09% at fixed 0.70 to 64.94% (A) and 65.59% (B).
   Study-kit leaf precision rose to 86.90%, but recall fell to 82.95%.
   Primary quick score accuracy fell to 78.79%, below the 93.94% baseline.

4. **The synthetic corpus density still drives thresholds to the ceiling.**
   The whole-draft corpus has 2.27 gold leaves per draft (5.69% density).
   Study-kit gold drafts have 11.0 gold leaves per draft (27.5% density).
   Twenty-five of 40 (A) and 24 of 40 (B) leaf thresholds again sit at 0.95.

5. **The applicability variant adds cost without gate gain.**
   Variant B has the same primary top-pair accuracy as Variant A (78.79%).
   Its weighted MAE is slightly worse (15.91 against 15.36).
   It uses 149,850 more input tokens on the gate (18.42% more).

6. **Median aggregation matters.**
   Fixed-0.7 run accuracy ranges from 90.91% to 93.94% on the primary pool.
   Calibrated arms are stable at 78.79% across all three runs.
   The recorded baseline is also a per-case median, so the matched aggregation is now consistent.

7. **Leaf accuracy no longer predicts the symbolic gate.**
   Variant A and B improve leaf micro F1 from 83.24% to 84.88% and precision from 79.38% to 86.90%.
   They still lose score bands because they drop recall on `taskContext` and `functional` leaves that feed the tops.

8. **Provider and lifecycle behavior held.**
   All 2,955 live calls succeeded with zero failures.
   Calibration cost $1.241898 standard and gate cost $0.108783 standard.
   Dispose blocked further runs and the provider disposed with zero retained draft text or vectors.

### Surprising Findings

- Fixed-0.7, which failed the previous gate, now passes the primary 11-case gate after truth reconciliation and median-of-3 aggregation.
- A whole-draft realistic corpus still produced 25 and 24 thresholds at the 0.95 ceiling.
- Calibrated variants have higher leaf F1 but 15 points lower primary top-pair accuracy than fixed-0.7.
- All three arms still produce identical top-3 mock suggestions, deep-question lists and specificity ties on most fixtures; those criteria remain weak discriminators.

### What We Still Don't Know

- Whether the fixed-0.7 pass survives a fresh held-out gate with human-audited truth.
- Whether a lower-density-to-higher-density calibration transfer can ever avoid the 0.95 threshold ceiling without changing the threshold objective.
- Whether more than 3 repeats change the fixed-0.7 median.
- Whether the self-derived 4 vague cases should stay in the eventual product-quality standard.
- Whether prompt-injection or repeated-call reliability risks change the provider decision.

## Recommendation

### Decision: Iterate, do not ship

**Rationale:**
Fixed-0.7 is the first TypeSafe draft-map configuration to pass the primary validated 11-case gate.
The pass ties baseline top-pair accuracy and improves weighted MAE under matched median-of-3 aggregation.
It still fails the all-15 and self-derived pools and requires 3 live calls per draft.
The calibrated variants fail the primary gate on every pool and add computed threshold complexity; Variant B also adds input-token cost without accuracy gain.
Do not wire any variant into production yet.

### If Iterating

- **Keep:** the fixed-0.7 40-question contract as the simplest passing candidate on the primary pool.
- **Drop:** synthetic-corpus per-leaf calibration and the 47-question applicability variant from the next gate attempt.
- **Next experiment:** test fixed-0.7 on a fresh held-out pool that includes vague drafts and human-audited truth, with matched baseline repeats.
- **Do not:** tune thresholds on the gate fixtures or claim production readiness from a primary-pool tie alone.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve prototype, whole-draft corpus, reconciled truth, policy, raw results and report on `feat/draft-map-reconciled-eval` | Evaluation agent | Done |
| Record the reconciled gate result and the fixed-0.7 primary-pool pass in the cascade plan | Evaluation agent | 2026-12-23 |
| Keep the prototype out of production pending a fresh held-out gate and cost review | Owner | Open |
| Decide the authoritative long-term truth standard and whether self-derived vague cases stay in the gate | Owner | Next cycle |
| Keep the trigger one-word negation risk open as a separate issue | Owner | Open |

## Appendix

### Raw Data

- `prototype/draft-map/eval/results/whole-draft-calibration-probabilities.json`
- `prototype/draft-map/eval/results/whole-draft-calibrated-policy.json`
- `prototype/draft-map/eval/results/whole-draft-calibration-probe.json`
- `prototype/draft-map/eval/results/whole-draft-fixed-40-results.json`
- `prototype/draft-map/eval/results/whole-draft-calibrated-40-results.json`
- `prototype/draft-map/eval/results/whole-draft-calibrated-47-results.json`
- `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/whole-draft-fixed-40-results.json`
- `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/whole-draft-calibrated-40-results.json`
- `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/whole-draft-calibrated-47-results.json`
- `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/whole-draft-calibrated-policy.json`
- `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/whole-draft-calibration-probe.json`
- Fixtures: `prototype/draft-map/eval/fixtures/`
- Whole-draft calibration fixture: `prototype/draft-map/eval/fixtures/whole-draft-calibration.json`
- Reconciled truth fixture: `prototype/draft-map/eval/fixtures/reconciled-cascade-truth.json`
- Gold fixture: `prototype/draft-map/eval/fixtures/gold.json`
- Plan: `prototype/draft-map/typesafe-reconciled-plan.md`

### Statistical Methodology

- Design: paired fixture evaluation with recorded product baseline and three TypeSafe arms.
- Truth reconciliation: nearest label-derived `deriveTops` band, ties upward; primary validated 11, secondary self-derived 4 and all 15.
- Gold fixture: version 1.1; bucket validation in the harness.
- Calibration: whole-draft corpus from pinned v2 calibration split; 19-point grid from 0.05 to 0.95; per-leaf F1 with higher-threshold tie-break and global micro-F1 fallback; applicability thresholds by bucket leaf micro F1 after suppression.
- Repeats: 3 live repeats per arm per draft; score tops use per-top median across runs; leaf maps use per-leaf median probability across runs.
- Intervals: Wilson 95% intervals for accuracy rates; bootstrap 95% intervals over per-draft means for suggestion precision and recall with 2,000 resamples and seed 20261222.
- No p-values are used as decision evidence.
- Sample size: 1,355 whole drafts; 2,955 live calls; 8 study-kit drafts; 11 validated and 4 self-derived cascade cases; 2 deep pairs; 2 specificity pairs; 96 stress rows; 6 trigger scenarios.

### Known Issues

- The whole-draft corpus remains synthetic and constructive.
  Its labels are repository-authored; 121 rows received an independent blind audit with 113 / 121 exact sets, not human real-world data.
- The primary 11-case pool excludes the 4 self-derived vague cases.
  The all-15 and self-derived results are reported so the gate result cannot be read as uniform across all cases.
- Threshold selection is capped at 0.95; 25 of 40 and 24 of 40 leaves hit the ceiling.
- In-sample calibration metrics are optimistic.
- The product baseline is recorded from 2-3 prior quick-lane runs; the treatment uses 3 live runs.
- Consumer steps remain mocked.
- The TypeSafe API adds draft-text egress, key handling and external availability risk.
  The prototype reads the key from an explicit env-file path and never prints or copies it.
- The historical calibration report predates the gold label and truth-standard reconciliation; its errata points to this report.
- Prompt-injection probes remain out of scope.

---

*Results documented on 2026-12-23. Decision recorded on 2026-12-23.*
