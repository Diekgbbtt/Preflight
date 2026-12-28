---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: TypeSafe calibration and applicability variants (study-kit tasks A and B)

Intermediary measurement artifacts: branch `feat/draft-map-reconciled-eval` at commit `b14f68e`, under `docs/measurements/draft-map-typesafe-calibration-2026-12-23/` and `prototype/draft-map/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | draft-map-typesafe-calibration-2026-12-23 |
| **Experiment Name** | TypeSafe draft-map with per-leaf calibration and 7-bucket applicability gate |
| **Status** | Completed; gate failed for both variants |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired within fixture: recorded product baseline, fixed-0.7 40-question reference, calibrated-40 variant A and calibrated-47 variant B |
| **Total Sample Size** | 490 calibration rows, 980 live calibration calls, 2 probe calls, 54 gate calls (27 per variant), 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/draft-map/typesafe-calibration-plan.md`, `prototype/draft-map/typesafe-request-contract.md`, and `docs/adr/0005-the-rule-tier-adopts-the-layered-rubric.md` |
| **Raw data** | `prototype/draft-map/eval/results/calibrated-40-results.json`, `calibrated-47-results.json`, `calibrated-policy.json`, `calibration-probabilities.json`, `calibration-probe.json`; copies of the gate files are in `docs/measurements/draft-map-typesafe-calibration-2026-12-23/` |

The provider step was live.
Every calibration row used one 40-question request and one 47-question request to `jev-1.16.0`.
The 47-question request added seven applicability Nouls for the six details and `successCriterions`.
Thresholds were selected offline on the frozen calibration subset and committed before any gate call.
Consumer steps remain mocked with the existing seeded fixtures.
No generative model calls were made and no package dependency was added.
The prototype remains throwaway and out of production.

The calibration corpus is the pinned `feat/draft-map-shallow-heads` commit `01a0e31` corpus version 1.0.
The live calibration subset was pre-registered and frozen in `eval/fixtures/calibration-subset.json`.
It contains 490 rows across five domains, 98 rows per domain, with all 40 leaves covered.
The gate fixtures were not used for threshold selection.

## Hypothesis Recap

**Original Hypothesis:**

> Per-leaf threshold calibration on a separated calibration subset, with or without 7 detail-applicability Nouls gated in code, can fix TypeSafe over-labelling and match or beat the current product path on the unchanged four-criterion gate at bounded complexity.

**Success Criteria:**

- Quick suggestions relevance matches or beats baseline on precision@3 and recall@3.
- Quick score accuracy matches or beats baseline on top-pair accuracy and weighted-score MAE.
- Deep-review question accuracy matches or beats baseline on precision@3 and recall@3.
- Improved-prompt specificity delta matches or beats baseline.
- Error-injection stress stays within 20 percent relative degradation on all primary metrics.
- Trigger simulation has zero stale deliveries.
- Gate passes only when every criterion above passes.
- Prefer calibrated 40 over calibrated 47 when both pass.
- Do not tune thresholds, criteria or question text on the gate fixtures.

## Results

### Primary Metric: Quick suggestions relevance

Suite: 8 study-kit drafts.
Baseline is current `core/src/analyze.ts` `analyzeRules()` findings and questions.
Treatment is the draft-map top-3 ranked missing leaves.
Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control (product baseline) | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |
| Fixed-0.7 40-question reference | 100.00% | 42.34% | 24 / 24 | 100.00 - 100.00% | 29.46 - 56.92% |
| Variant A: calibrated 40 | 95.83% | 41.44% | 23 / 24 | 87.50 - 100.00% | 27.68 - 56.25% |
| Variant B: calibrated 47 | 95.83% | 41.44% | 23 / 24 | 87.50 - 100.00% | 27.68 - 56.25% |

Observed difference from baseline for both calibrated variants: +62.50 percentage points precision@3 and +30.23 points recall@3.

Statistical significance: not inferential.
The fixtures are seeded and consumers are mocked.
The recorded fixed-0.7 reference is from `docs/measurements/draft-map-typesafe-2026-12-23/results.md`.
Both calibrated variants pass this criterion.

Interpretation: both variants still beat baseline on suggestions.
They lose one slot against the fixed-0.7 reference.
The miss is `B-vague`, whose top-3 list includes already-present `Capability` beside two gold gaps.
The high precision remains partly a fixture property.
Vague drafts suggest proof leaves; non-vague drafts suggest the same consequent leaves.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth.
Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`.
The weighted-score MAE triple-count bug in the previous harness is fixed here.
Corrected baseline weighted-score MAE is 8.53; the old report showed 25.6 and 37.8.

| Variant | Top-pair accuracy | Correct pairs | 95% Wilson CI | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---|---:|---:|
| Control (product baseline) | 95.56% | 43 / 45 | 85.17 - 98.77% | 0.467 | 8.53 |
| Fixed-0.7 40-question reference | 80.00% | 36 / 45 | 66.18 - 89.10% | 0.578 | 12.60 |
| Variant A: calibrated 40 | 75.56% | 34 / 45 | 61.33 - 85.76% | 0.644 | 16.00 |
| Variant B: calibrated 47 | 68.89% | 31 / 45 | 54.33 - 80.47% | 0.800 | 18.87 |

Observed difference from baseline: Variant A is -20.00 percentage points on top-pair accuracy and +7.47 on weighted-score MAE.
Variant B is -26.67 points and +10.34 on MAE.

| Top | Control correct | Fixed 40 correct | Variant A correct | Variant A signed delta | Variant B correct | Variant B signed delta |
|---|---:|---:|---:|---:|---:|---:|
| context | 15 / 15 | 12 / 15 | 11 / 15 | -3.00 | 9 / 15 | -5.00 |
| changeReq | 15 / 15 | 11 / 15 | 9 / 15 | -5.00 | 9 / 15 | -5.00 |
| successCriterions | 13 / 15 | 13 / 15 | 14 / 15 | +1.00 | 13 / 15 | 0.00 |

Both calibrated variants fail this criterion.
The 8-draft study-kit gold score block is stronger than the cascade suite.
There Variant A and Variant B both reach 95.83% (23 / 24) with weighted-score MAE 4.88.
The fixed-0.7 reference had 91.67% (22 / 24) with corrected MAE 6.25.
The only remaining study-kit miss for both variants is `A-vague` `changeReq` (gold 0, predicted 10).

Cells over 5 points on the cascade suite:

| Case | Top | Truth | Variant A | Variant B |
|---|---|---:|---:|---:|
| catalog-vague | context | 10 | 10 | 0 |
| edit-vague | changeReq | 10 | 0 | 0 |
| edit-strong | changeReq | 20 | 10 | 10 |
| rules-benchmark | context | 20 | 10 | 10 |
| rules-benchmark | changeReq | 20 | 10 | 10 |
| rules-benchmark | successCriterions | 10 | 20 | 20 |
| fewshot-rewrite | changeReq | 20 | 0 | 0 |
| fewshot-rewrite | successCriterions | 15 | 15 | 0 |
| answers-vague | context | 10 | 0 | 0 |
| answers-vague | changeReq | 10 | 0 | 0 |
| gaps-vague | context | 10 | 10 | 0 |
| rules-vague | context | 10 | 0 | 0 |
| rules-vague | changeReq | 10 | 0 | 0 |
| fewshot-vague | context | 10 | 0 | 0 |

Variant A has 11 mismatch cells over 5 points; Variant B has 14; the fixed-0.7 reference had 9.
The failure is mostly under-scoring `context` and `changeReq` on vague and mid drafts.

A diagnostic on the same Variant A live probabilities showed the threshold effect directly.
At fixed 0.7 those new probabilities would score 38 / 45 (84.44%) on the cascade suite.
With the frozen calibrated-40 thresholds they score 34 / 45 (75.56%).
Applying the calibrated-40 thresholds offline to the previous fixed-run leaf probabilities gives 33 / 45 (73.33%).
The calibration shifted decisions downward and increased under-labelling.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start`, `B-start`), 3 questions each.
Baseline targets come from the recorded questions.
Treatment questions are mock questions generated from draft-map top-3 missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Fixed-0.7 40-question reference | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Variant A: calibrated 40 | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Variant B: calibrated 47 | 100.00% | 35.42% | 6 / 6 | 0.00% |

Observed difference from baseline: +33.33 percentage points precision@3 and +11.81 points recall@3 for both variants.

Interpretation: both variants pass this criterion with the same generic consequent-leaf list as the fixed reference.
Both partial drafts still receive the same three targets: `Named cross-component consequence`, `Decision settled or delegated` and `Work order`.
Forbidden-target rate is zero.
The mocked question generator cannot distinguish better leaf maps.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`).
Baseline is the recorded QA enhanced prompt.
Treatment is a mock improvement that appends the seeded answer paragraph when the draft map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta |
|---|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 |
| Fixed-0.7 40-question reference | +0.20 | +0.20 | +0.20 |
| Variant A: calibrated 40 | +0.20 | +0.20 | +0.20 |
| Variant B: calibrated 47 | +0.20 | +0.20 | +0.20 |

Observed difference: 0.00.
Both variants pass only by tying baseline.
The mock rewrite fires on any non-empty missing list, so this criterion still does not validate map specificity.

### Secondary Metrics

Calibration subset and selection:

| Item | Value |
|---|---:|
| Source corpus | `feat/draft-map-shallow-heads` commit `01a0e31`, version 1.0 |
| Source sha256 | `30645eb384f990e8213741c97ecbce8c9762d491e04f95825e25ad2b5e9838e2` |
| Calibration split rows | 1,690 |
| Frozen subset rows | 490 |
| Domains | 5, 98 rows each |
| Origins | 200 leaf-template, 130 combo-template, 100 realistic-template, 60 vague-negative |
| Leaf positive support | 5 to 86 rows per leaf |
| Leaf negative support | at least 404 rows per leaf |
| Exact or normalized fixture overlap | 0 |
| Leaf fallbacks used | 0 (40-question), 0 (47-question) |
| Applicability fallbacks used | 0 |
| Threshold grid | 0.05 to 0.95 in steps of 0.05 |
| 40-question threshold range / median | 0.10 to 0.95 / 0.95 |
| 47-question threshold range / median | 0.10 to 0.95 / 0.95 |
| Leaves at grid ceiling 0.95 | 23 of 40 in both contracts |
| Applicability thresholds | systemContext 0.90, taskContext 0.95, functional 0.85, nonFunctional 0.95, target 0.95, consequents 0.95, successCriterions 0.95 |

In-sample calibration leaf metrics on the 490-row subset:

| Policy | Precision | Recall | F1 | TP | FP | FN |
|---|---:|---:|---:|---:|---:|---:|
| Fixed 0.70, 40-question | 25.52% | 88.29% | 39.59% | 716 | 2,090 | 95 |
| Variant A leaf thresholds | 38.83% | 88.78% | 54.03% | 720 | 1,134 | 91 |
| Variant B leaf thresholds, no gate | 39.21% | 88.53% | 54.35% | 718 | 1,113 | 93 |
| Variant B leaf thresholds plus gate | 40.94% | 85.57% | 55.39% | 694 | 1,001 | 117 |

Held-out study-kit leaf metrics against the 8-draft gold labels:

| Variant | Leaf micro precision | Leaf micro recall | Leaf micro F1 | TP / FP / FN | Detail presence accuracy |
|---|---:|---:|---:|---|---:|
| Fixed-0.7 40-question reference | 75.51% | 86.05% | 80.43% | 74 / 24 / 12 | 85.71% (48 / 56) |
| Variant A: calibrated 40 | 83.15% | 86.05% | 84.57% | 74 / 15 / 12 | 85.71% (48 / 56) |
| Variant B: calibrated 47 | 86.90% | 84.88% | 85.88% | 73 / 11 / 13 | 89.29% (50 / 56) |

Leaf counts by detail on the 8 study-kit drafts:

| Detail | Gold | Fixed pred | A pred | A TP / FP / FN | B pred | B TP / FP / FN |
|---|---:|---:|---:|---|---:|---|
| systemContext | 12 | 9 | 9 | 9 / 0 / 3 | 9 | 9 / 0 / 3 |
| taskContext | 15 | 15 | 13 | 11 / 2 / 4 | 13 | 11 / 2 / 4 |
| functional | 27 | 27 | 26 | 22 / 4 / 5 | 25 | 21 / 4 / 6 |
| nonFunctional | 0 | 9 | 7 | 0 / 7 / 0 | 4 | 0 / 4 / 0 |
| target | 18 | 26 | 20 | 18 / 2 / 0 | 19 | 18 / 1 / 0 |
| consequents | 0 | 0 | 0 | 0 / 0 / 0 | 0 | 0 / 0 / 0 |
| successCriterions | 14 | 12 | 14 | 14 / 0 / 0 | 14 | 14 / 0 / 0 |

The applicability gate suppressed leaf evidence rows mostly in `consequents` (48), `nonFunctional` (36), `functional` (12) and `successCriterions` (6).
Only 2 of the suppressed evidence rows had a leaf probability above its leaf threshold.
The gate reduced `nonFunctional` false positives from 7 to 4 and `target` from 2 to 1 in the live gate run.

Other secondary rates:

| Metric | Value |
|---|---:|
| Suggestion duplicate rate | 0% |
| Suggestion malformed rate | 0% |
| Deep forbidden-target rate | 0% |

Provider and runtime measurements:

| Variant or phase | Calls | Failures | Input tokens | Output tokens | Mean latency | Standard cost | Promo cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| Probe (both contracts) | 2 | 0 | 21,828 | 2,281 | 255.0 ms | $0.000917 | $0.000458 |
| Calibration (both contracts) | 980 | 0 | 10,693,356 | 1,117,690 | 205.9 ms | $0.449121 | $0.224560 |
| Variant A gate (40-question) | 27 | 0 | 271,135 | 28,620 | 183.3 ms | $0.011388 | $0.005694 |
| Variant B gate (47-question) | 27 | 0 | 321,085 | 32,967 | 206.7 ms | $0.013486 | $0.006743 |
| Total this experiment | 1,036 | 0 | 11,307,404 | 1,181,558 | - | $0.474911 | $0.237455 |

Pricing source: TypeSafe docs read on 2026-12-23.
Input is $0.042 per million tokens at standard rates and $0.021 promotional through 2026-12-31 UTC.
Output tokens are free.
The 47-question contract uses 49,950 more input tokens than the 40-question contract on the 27 gate calls (18.42% more).

Complexity and lifecycle:

| Metric | Value |
|---|---:|
| Prototype package dependencies | 0 |
| `node_modules` size | 0 bytes |
| `draft-map.mjs` bytes | 13,687 |
| `typesafe.mjs` bytes | 14,316 |
| `run-eval.mjs` bytes | 33,217 |
| `calibrated-policy.json` bytes | 38,832 |
| Retained draft text after dispose | 0 |
| Retained leaf vectors after dispose | 0 |
| Provider disposed | true |
| Dispose blocks further runs | true |

### Guardrail Metrics

| Metric | Control | Variant A | Variant B | Threshold | Status |
|---|---:|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.21% | 95.83% / 41.44% | 95.83% / 41.44% | Match or beat baseline | Pass |
| Quick score top-pair accuracy and weighted MAE | 95.56% / 8.53 | 75.56% / 16.00 | 68.89% / 18.87 | Match or beat baseline | Fail |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 100.00% / 35.42% | 100.00% / 35.42% | Match or beat baseline | Pass |
| Improved specificity delta | +0.20 | +0.20 | +0.20 | Match or beat baseline | Pass, tied |
| Stress max relative drop | clean row | 8.70% | 8.70% | At most 20% per mode | Pass |
| Trigger stale deliveries | 0 | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word negation edit | fresh | stale, no run scheduled | stale, no run scheduled | Recorded risk | Open risk |
| Engine dispose and retention | active | blocks runs, provider disposed, 0 retained | same | Lifecycle end | Pass |
| Provider calls and failures | n/a | 27 calls, 0 failures | 27 calls, 0 failures | Fail closed | Pass |
| Calibration provider calls and failures | n/a | 980 calls, 0 failures | same | Fail closed | Pass |
| Package dependencies | 0 | 0 | 0 | Recorded complexity | Pass |
| External API dependency | none local | TypeSafe HTTPS plus API key | same | Recorded risk | Risk observed |

Stress modes are identical for Variant A and Variant B:

| Error mode | Rows | Suggestion precision@3 | Suggestion recall@3 | Score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 95.83% | 41.44% | 95.83% | 0.00% | Pass |
| part_drop | 24 | 91.67% | 40.55% | 87.50% | 8.70% | Pass |
| threshold_noise | 24 | 91.67% | 40.55% | 97.22% | 4.35% | Pass |
| false_present | 24 | 95.83% | 39.21% | 91.67% | 5.39% | Pass |

Harness errata:
- `scoreMetrics` summed weighted-score absolute difference inside the per-top loop and triple-counted weighted-score MAE.
  The bug is fixed; corrected values are used in this report and the prior gate direction is unchanged.
- Stale-delivery count now comes from scenario outcomes instead of a hardcoded zero; observed stale deliveries remain zero.

## Segment Analysis

### By task: quick suggestions

| Segment | Control precision / recall | Calibrated variants precision / recall | Difference |
|---|---:|---:|---:|
| Task A: shop search | 25.00% / 6.35% | 100.00% / 41.82% | +75.00 / +35.47 pp |
| Task B: account settings | 41.67% / 16.07% | 91.67% / 41.07% | +50.00 / +25.00 pp |

### By draft state: quick suggestions

| Segment | Control precision / recall | Calibrated variants precision / recall | Difference |
|---|---:|---:|---:|
| vague | 66.67% / 14.29% | 83.33% / 17.86% | +16.67 / +3.57 pp |
| partial | 33.33% / 11.81% | 100.00% / 35.42% | +66.67 / +23.61 pp |
| complete | 16.67% / 6.25% | 100.00% / 37.50% | +83.33 / +31.25 pp |
| enhanced | 16.67% / 12.50% | 100.00% / 75.00% | +83.33 / +62.50 pp |

### By score top: cascade t0

| Segment | Control correct | Fixed 40 correct | Variant A correct | Variant B correct |
|---|---:|---:|---:|---:|
| context | 15 / 15 | 12 / 15 | 11 / 15 | 9 / 15 |
| changeReq | 15 / 15 | 11 / 15 | 9 / 15 | 9 / 15 |
| successCriterions | 13 / 15 | 13 / 15 | 14 / 15 | 13 / 15 |

### Segment Insights

The calibrated thresholds improved leaf precision and reduced false positives.
Held-out leaf micro precision rose from 75.51% to 83.15% for Variant A and 86.90% for Variant B.
`nonFunctional` false positives fell from 9 to 7 and then 4.
`target` false positives fell from 8 to 2 and then 1.

The score failure moved to under-labelling.
Task-context and functional recall dropped under the higher thresholds.
The cascade truth penalizes missing context and change-request leaves on vague and mid drafts.
The synthetic calibration corpus consists of short part rows, mostly single-leaf templates.
Its selected thresholds concentrate at 0.95, which is too strict for longer drafts with more mixed evidence.
Variant B adds applicability gating but still fails more score cells because its leaf thresholds and live responses differ.
The applicability gate does not fix the gate failure and adds input-token cost.

## Visualization

Not applicable.
Tables and confidence intervals carry the result.

## Learnings

### What We Learned

1. **Calibration improved leaf labels but not the score gate.**
   Leaf micro precision rose from 75.51% to 83.15% (A) and 86.90% (B), and study-kit top-pair accuracy rose from 91.67% to 95.83%.
   Quick score top-pair accuracy still fell from the 95.56% baseline to 75.56% (A) and 68.89% (B).
   The gate still fails on quick score accuracy and weighted-score MAE.

2. **The calibration corpus distribution dominates the thresholds.**
   The learned-tier calibration subset has 1,690 synthetic part rows across five domains.
   The frozen 490-row subset covers all 40 leaves with 5 to 86 positives each.
   Per-leaf F1 selects 0.95 for 23 of 40 leaves in both contracts.
   Short single-leaf rows push the thresholds to the grid ceiling.

3. **Higher thresholds cause the cascade regression.**
   On the Variant A live probabilities, fixed 0.70 would score 38 / 45 cascade pairs.
   The frozen thresholds score 34 / 45.
   Offline application of those thresholds to the old fixed-run probabilities scores 33 / 45.
   The threshold change, not live-run drift, is the main cause.

4. **The 47-question applicability gate reduces false positives but not score error.**
   It cut `nonFunctional` false positives from 7 to 4 and `target` from 2 to 1.
   It also used 18.42% more input tokens on the gate.
   Its overall score accuracy is lower than Variant A (68.89% against 75.56%).

5. **In-sample calibration looked better than held-out behavior.**
   On the calibration subset, leaf micro F1 rose from 39.59% at fixed 0.70 to 54.03% (A) and 55.39% (B).
   On the 8 study-kit drafts, leaf micro F1 rose from 80.43% to 84.57% and 85.88%.
   The cascade score suite is the harder test and it regressed.

6. **The record remains simple and cheap.**
   The experiment made 1,036 live calls with 0 failures.
   Total input was 11,307,404 tokens, costing about $0.475 at standard rates and $0.237 at promotional rates.
   Prototype dependencies remain zero.

7. **Lifecycle, stress and stale-delivery checks pass.**
   Stress max relative drop was 8.70% in `part_drop`, inside the 20% guardrail.
   Trigger simulation kept zero stale deliveries and stale results discarded.
   Dispose blocked further runs and disposed the provider with zero retained text or vectors.
   The one-word negation risk remains open.

8. **Live response variation was visible outside the skipped probes.**
   Two 40-question live runs on the same study-kit drafts differed by up to 0.16 in one leaf probability and 0.0139 on average.
   At fixed 0.70 the second live run scored 38 / 45 cascade pairs instead of the recorded 36 / 45.
   Repeated-call reliability was not probed, per owner scope.

### Surprising Findings

- A calibration policy can raise leaf F1 while lowering downstream quick score accuracy.
  The symbolic bands are sensitive to missing leaves, so the precision-recall trade-off matters more than F1 alone.
- The 8-draft study-kit gold block improved to 23 / 24, while the 15-case cascade suite worsened.
  The two truth sets disagree on vague drafts and weight context and changeReq failures differently.
- Twenty-three of 40 leaves chose the 0.95 grid ceiling in both contracts.
  The grid ceiling itself may censor the F1-optimal thresholds on this corpus.
- Only 2 leaf evidence rows above their leaf threshold were removed by the applicability gate on the study-kit drafts.
  Most gated leaves were already absent under the leaf thresholds.

### What We Still Don't Know

- Whether a realistic whole-draft calibration set with independent labels selects thresholds that preserve cascade recall.
- Whether a lower or wider threshold grid changes the calibration result, or whether the corpus itself is the mismatch.
- Whether the 47-question applicability contract helps with a better calibration set.
- How stable live leaf probabilities are across repeated calls.
- Whether any non-production use of the draft-map path is worth its external API and privacy cost.

## Recommendation

### Decision: Kill the TypeSafe draft-map path as a production candidate

**Rationale:**
Both calibrated variants fail the unchanged gate on quick score accuracy and weighted-score MAE.
Variant A scores 75.56% top-pair accuracy against the 95.56% baseline; Variant B scores 68.89%.
The 47-question applicability variant adds input-token cost and complexity without fixing the score gate.
The synthetic calibration corpus shifted thresholds upward and traded away the recall needed by the symbolic bands.
Leaf precision and F1 improved, but the downstream four-criterion gate did not.
Do not wire TypeSafe, per-leaf calibration or applicability gating into quick review, deep review, the extension or production code.

### If Revisiting

- **Why we are killing this version:**
  The gate fails by 20 percentage points or more on quick score accuracy.
  The calibration gains appear in-sample and in leaf precision only.
  The external API adds data egress, key handling and availability risk.
- **What would change the decision:**
  A consented realistic whole-draft calibration set with independent labels, pre-registered before any gate run.
  A fresh held-out gate with its own recorded baseline, separate from these fixtures.
- **Do not:**
  Do not tune thresholds or criteria on the existing 8 study-kit drafts or 15 cascade cases.
  Do not run more threshold variants on the synthetic part corpus.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve the throwaway prototype, calibration subset, policy, raw results and report on `feat/rule-tier-hierarchy` | Evaluation agent | Done |
| Keep the deterministic rule-tier alignment decision; do not add a TypeSafe or learned labeller to production | Owner | Recorded |
| Record the failed calibration gate in the cascade plan and ADR trail | Evaluation agent | 2026-12-23 |
| Build a realistic consented whole-draft calibration corpus before any revisit | Owner / next cycle | To schedule |
| Keep the trigger one-word negation risk open as a separate issue | Owner | Open |
| Prompt-injection and repeated-call reliability probes | Owner | Skipped for this experiment |

## Appendix

### Raw Data

- `prototype/draft-map/eval/results/calibration-probabilities.json`
- `prototype/draft-map/eval/results/calibrated-policy.json`
- `prototype/draft-map/eval/results/calibration-probe.json`
- `prototype/draft-map/eval/results/calibrated-40-results.json`
- `prototype/draft-map/eval/results/calibrated-47-results.json`
- `prototype/draft-map/eval/results/results.json` (fixed-0.7 reference)
- `docs/measurements/draft-map-typesafe-calibration-2026-12-23/calibrated-40-results.json`
- `docs/measurements/draft-map-typesafe-calibration-2026-12-23/calibrated-47-results.json`
- `docs/measurements/draft-map-typesafe-calibration-2026-12-23/calibrated-policy.json`
- `docs/measurements/draft-map-typesafe-calibration-2026-12-23/calibration-probe.json`
- Fixtures: `prototype/draft-map/eval/fixtures/`
- Calibration subset: `prototype/draft-map/eval/fixtures/calibration-subset.json`
- Plan: `prototype/draft-map/typesafe-calibration-plan.md`
- Contract: `prototype/draft-map/typesafe-request-contract.md`
- Previous report: `docs/measurements/draft-map-typesafe-2026-12-23/results.md`

### Statistical Methodology

- Design: paired fixture evaluation with recorded product baseline and two treatment variants.
- Calibration data: pinned learned-tier v1 calibration split, frozen pre-registered 490-row subset.
- Calibration subset: all 60 vague-negative, all 130 combo-template, 200 leaf-template (one per leaf and domain), 100 realistic-template (every 7th row per domain, capped at 20).
- Threshold selection: 19-point grid from 0.05 to 0.95; per-leaf F1 maximization with higher-threshold tie-break; global micro-F1 fallback with fewer than 2 positives or negatives.
- Applicability selection: per-bucket leaf micro F1 after suppression with fixed leaf thresholds; higher-threshold tie-break; global fallback for low support.
- Intervals: Wilson 95% intervals for hit rates; bootstrap 95% intervals over per-draft means for suggestion precision and recall with 2,000 resamples and seed 20261222.
- No p-values are used as decision evidence.
- The fixtures are seeded, consumers are mocked and the live model responses are single-run except the probe and calibration rows.
- Sample size: 490 calibration rows, 1,036 live calls this experiment, 8 study-kit drafts, 15 cascade cases, 2 deep pairs, 2 specificity pairs, 96 stress rows, 6 trigger scenarios.

### Known Issues

- The learned-tier corpus is synthetic and templatic.
  Its calibration rows are short parts, not full drafts.
  The subset is domain-disjoint from training and test, and has zero overlap with evaluation fixtures, but it still differs in style from the gate drafts.
- The selected thresholds are capped at 0.95; 23 of 40 leaves hit that ceiling in both contracts.
- In-sample calibration metrics are optimistic because thresholds were selected on those rows.
- Live TypeSafe answers varied across two 40-question runs on the same drafts; repeated-call reliability probes were skipped per owner.
- Gate gold labels, baseline targets and mocked consumers are orchestrator-authored and do not prove live deep-review or rewrite quality.
- The corrected weighted-score MAE changes the historical numbers in the previous report; the gate direction is unchanged.
- The TypeSafe API adds draft-text egress, key handling and external availability risk.
  The prototype reads the key from an explicit env-file path and never prints or copies it.
- Prompt-injection probes were skipped per owner.

### Errata (2026-12-23)

- `gold.json` version 1.1 moves `A-partial` `Worked example` from `taskContext` to `functional`.
  The leaf metrics table in this report used the invalid bucket and is superseded by the reconciled report.
- `A-vague` and `B-vague` now include `What changes there` under the reconciled vague-draft standard.
  Study-kit top-pair accuracy and suggestion gaps in this report predate that change and are superseded.
- Follow-up reconciled report: `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md`.

---

*Results documented on 2026-12-23. Decision recorded on 2026-12-23.*
