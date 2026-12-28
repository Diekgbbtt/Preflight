---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: TypeSafe draft-map MVP (study-kit tasks A and B)

Intermediary measurement artifacts: branch `feat/draft-map-reconciled-eval` at commit `b14f68e`, under `docs/measurements/draft-map-typesafe-2026-12-23/` and `prototype/draft-map/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | draft-map-typesafe-2026-12-23 |
| **Experiment Name** | Shared draft-map MVP with one TypeSafe decision request (40 leaf Nouls) |
| **Status** | Completed; gate failed |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired within fixture: baseline product path versus TypeSafe draft-map treatment |
| **Total Sample Size** | 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 error-injection rows, 6 trigger scenarios, 27 provider calls |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/draft-map/typesafe-request-contract.md` and `prototype/draft-map/typesafe-mvp-plan.md` |
| **Raw data** | `prototype/draft-map/eval/results/results.json` (copy: `docs/measurements/draft-map-typesafe-2026-12-23/results.json`) |

The provider step is live. Each draft map run sends one TypeSafe request to `jev-1.16.0` with 40 leaf Noul questions. The request uses a 0.7 leaf-present threshold, one threshold for all leaves. Consumer steps remain mocked with the existing seeded fixtures. No generative model calls were made. No package dependency was added.

## Hypothesis Recap

**Original Hypothesis:**

> One TypeSafe decision request that asks 40 whole-draft leaf questions with detailed leaf definitions can match or beat the current product path on quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity at lower complexity than the failed embedding MVP.

**Success Criteria:**

- Quick suggestions relevance matches or beats baseline on precision@3 and recall@3.
- Quick score accuracy matches or beats baseline on top-pair accuracy and weighted-score MAE.
- Deep-review question accuracy matches or beats baseline on precision@3 and recall@3.
- Improved-prompt specificity delta matches or beats baseline.
- Error-injection stress stays within 20 percent relative degradation on all primary metrics.
- Trigger simulation has zero stale deliveries.
- Gate passes only when every criterion above passes.

## Results

### Primary Metric: Quick suggestions relevance

Suite: 8 study-kit drafts. Baseline is current `core/src/analyze.ts` rule findings and questions. Treatment is the TypeSafe draft-map top-3 ranked missing leaves. Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |
| Treatment | 100.00% | 42.34% | 24 / 24 | 100.00 - 100.00% | 29.46 - 56.92% |

Observed difference: +66.67 percentage points on precision@3 and +31.13 points on recall@3.

Statistical significance: not inferential. The fixtures are seeded and consumers are mocked. The treatment passes this criterion.

Interpretation: TypeSafe leaf labels recover missing gaps that the embedding MVP missed. The high precision is partly a fixture property. Gold gaps are every non-conditional leaf absent from the draft. Top-three suggestions also collapse to repeated leaf sets. Vague drafts suggest the same three proof leaves. Non-vague drafts suggest the same three consequent leaves. The metric is saturated and does not prove nuanced suggestion quality.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth. Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`. Treatment uses TypeSafe leaf labels and the deterministic symbolic bands.

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Control | 95.56% | 43 / 45 | 0.467 | 25.6 |
| Treatment | 80.00% | 36 / 45 | 0.578 | 37.8 |

Observed difference: -15.56 percentage points on top-pair accuracy and +12.2 on weighted-score MAE.

95% Wilson intervals: control top-pair accuracy 85.17 - 98.77%; treatment 66.18 - 89.10%.

| Top | Control correct | Treatment correct | Baseline signed delta | Treatment signed delta |
|---|---:|---:|---:|---:|
| context | 15 / 15 (100%) | 12 / 15 (80.00%) | +2.33 | -0.67 |
| changeReq | 15 / 15 (100%) | 11 / 15 (73.33%) | -2.33 | -2.67 |
| successCriterions | 13 / 15 (86.67%) | 13 / 15 (86.67%) | -1.00 | +2.00 |

Interpretation: Treatment fails this criterion. Nine of 45 top-pair cells disagree with truth, versus two for control. Main failures are under-scored `changeReq` on four cases and under-scored `context` or `changeReq` on vague cases. One case over-scores `successCriterions` by 15 points.

Mismatch cells over 5 points:

| Case | Top | Truth | Treatment |
|---|---|---:|---:|
| edit-vague | successCriterions | 0 | 15 |
| edit-strong | changeReq | 20 | 10 |
| rules-benchmark | changeReq | 20 | 10 |
| rules-benchmark | successCriterions | 10 | 20 |
| fewshot-rewrite | changeReq | 20 | 10 |
| answers-vague | context | 10 | 0 |
| rules-vague | context | 10 | 0 |
| rules-vague | changeReq | 10 | 0 |
| fewshot-vague | context | 10 | 0 |

The 8-draft study-kit gold score block is stronger: top-pair accuracy 91.67% (22 / 24), weighted-score MAE 18.75, mean absolute step error 0.167. The only misses are `changeReq` on `A-vague` and `B-vague`, both predicted 10 against gold 0.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start`, `B-start`), 3 questions each. Baseline targets come from the recorded questions. Treatment questions are mock questions generated from TypeSafe draft-map top-3 missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Treatment | 100.00% | 35.42% | 6 / 6 | 0.00% |

Observed difference: +33.33 percentage points on precision@3 and +11.81 points on recall@3.

Interpretation: Treatment passes this criterion. Both partial drafts receive three gold-gap targets. Both treatment question lists are the same three consequent leaves: `Named cross-component consequence`, `Decision settled or delegated`, and `Work order`. Forbidden-target rate is zero in both arms.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`). Baseline is the recorded QA enhanced prompt. Treatment is a mock improvement that appends the seeded answer paragraph when the draft map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta |
|---|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 |
| Treatment | +0.20 | +0.20 | +0.20 |

Observed difference: 0.00. The treatment passes only by tying baseline.

Interpretation: The mock rewrite appends the missing fact whenever the missing-leaf list is non-empty. It does not prove the map identified the omitted requirement. This criterion still does not discriminate between good and bad label maps.

### Secondary Metrics

| Metric | Control | Treatment | Difference | Significant? |
|---|---:|---:|---:|---|
| Study-kit gold top-pair accuracy (8 drafts) | previous embedding 58.33% (14 / 24) | 91.67% (22 / 24) | +33.34 pp | Descriptive, not tested |
| Leaf micro precision (8 study-kit drafts) | previous embedding not measured this way | 75.51% (74 / 98) | descriptive | Not tested |
| Leaf micro recall (8 study-kit drafts) | previous embedding 11.63% (10 / 86) | 86.05% (74 / 86) | +74.42 pp | Descriptive, not tested |
| Leaf micro F1 | previous embedding not measured this way | 80.43% | descriptive | Not tested |
| Detail-presence accuracy (8 drafts, 7 buckets) | not measured | 85.71% (48 / 56) | descriptive | Not tested |
| Calibration leaf recall (4 QUICK_SYSTEM examples) | previous embedding 13.79% (4 / 29) | 82.76% (24 / 29) | +68.97 pp | Descriptive, not tested |
| Calibration leaf precision (4 QUICK_SYSTEM examples) | previous embedding 50.00% (4 / 8) | 53.33% (24 / 45) | +3.33 pp | Descriptive, not tested |
| Suggestion duplicate rate | 0% | 0% | 0 | Not tested |
| Suggestion malformed rate | 0% | 0% | 0 | Not tested |
| Deep forbidden-target rate | 0% | 0% | 0 | Not tested |

The previous embedding study-kit and calibration values come from `docs/measurements/draft-map-mvp-2026-12-22/results.md`. The 11.63% leaf micro recall is from the earlier analysis of the same 8 gold drafts; the published embedding report did not tabulate that metric.

Leaf precision by detail on the 8 study-kit drafts:

| Detail | Gold leaves | Predicted leaves | TP | FP | FN | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| systemContext | 12 | 9 | 9 | 0 | 3 | 100.00% | 75.00% |
| taskContext | 15 | 15 | 13 | 2 | 2 | 86.67% | 86.67% |
| functional | 27 | 27 | 22 | 5 | 5 | 81.48% | 81.48% |
| nonFunctional | 0 | 9 | 0 | 9 | 0 | 0.00% | n/a |
| target | 18 | 26 | 18 | 8 | 0 | 69.23% | 100.00% |
| consequents | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| successCriterions | 14 | 12 | 12 | 0 | 2 | 100.00% | 85.71% |

### Guardrail Metrics

| Metric | Control | Treatment | Threshold | Status |
|---|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.21% | 100.00% / 42.34% | Match or beat baseline | Pass |
| Quick score top-pair accuracy and MAE | 95.56% / 25.6 | 80.00% / 37.8 | Match or beat baseline | Fail |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 100.00% / 35.42% | Match or beat baseline | Pass |
| Improved specificity delta | +0.20 | +0.20 | Match or beat baseline | Pass, tied |
| Stress relative degradation | clean row | max 9.09% (`part_drop`) | At most 20% per mode | Pass |
| Trigger stale deliveries | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word meaning edit | fresh | stale, no run scheduled | Recorded risk | Risk observed |
| Engine dispose | active | blocks further runs; provider disposed | Lifecycle end | Pass |
| Retained draft text or vectors after dispose | vectors present | 0 | Cleared at lifecycle end | Pass |
| Provider calls and failures | n/a | 27 calls, 0 failures | Fail closed | Pass |
| Package dependencies | 1 direct (`@huggingface/transformers`) | 0 direct | Recorded complexity | Pass |
| External API dependency | none local | TypeSafe HTTPS + API key | Recorded risk | Risk observed |

Stress modes:

| Error mode | Rows | Suggestion precision@3 | Suggestion recall@3 | Score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 100.00% | 42.34% | 91.67% | 0.00% | Pass |
| part_drop | 24 | 91.67% | 40.55% | 83.33% | 9.09% | Pass |
| threshold_noise | 24 | 91.67% | 40.55% | 100.00% | 8.33% | Pass |
| false_present | 24 | 95.83% | 39.21% | 91.67% | 7.38% | Pass |

Provider and runtime measurements:

| Metric | Value |
|---|---:|
| Provider calls | 27 |
| Provider failures | 0 |
| Input tokens | 271,135 |
| Output tokens | 28,620 |
| Mean input tokens per call | 10,042 |
| Mean latency | 196.5 ms |
| Total provider latency | 5,305 ms |
| Estimated cost at standard rate | $0.011388 |
| Estimated cost at promotional rate | $0.005694 |
| Prototype package dependencies | 0 |
| `node_modules` size | 0 bytes |
| `draft-map.mjs` size | 11,167 bytes |
| `typesafe.mjs` size | 7,492 bytes |
| Eval harness size | 31,685 bytes |

Pricing source: TypeSafe docs read on 2026-12-23. Standard input price is $0.042 per million tokens. Promotional price is $0.021 per million through 2026-12-31 UTC. Output tokens are free.

## Segment Analysis

### By task: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| Task A: shop search | 25.00% / 6.30% | 100.00% / 41.80% | +75.00 / +35.50 pp | No |
| Task B: account settings | 41.67% / 16.10% | 100.00% / 42.90% | +58.33 / +26.80 pp | No |

### By draft state: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| vague | 66.67% / 14.30% | 100.00% / 21.40% | +33.33 / +7.10 pp | No |
| partial | 33.33% / 11.80% | 100.00% / 35.40% | +66.67 / +23.60 pp | No |
| complete | 16.67% / 6.20% | 100.00% / 37.50% | +83.33 / +31.30 pp | No |
| enhanced | 16.67% / 12.50% | 100.00% / 75.00% | +83.33 / +62.50 pp | No |

### By score top: cascade t0

| Segment | Control correct | Treatment correct | Difference | Significant? |
|---|---:|---:|---:|---|
| context | 15 / 15 | 12 / 15 | -3 | No formal test |
| changeReq | 15 / 15 | 11 / 15 | -4 | No formal test |
| successCriterions | 13 / 15 | 13 / 15 | 0 | No formal test |

### Segment Insights

The leaf denominator is much healthier than the embedding MVP. TypeSafe recall reaches 86.05% on the 8 study-kit drafts. The remaining score failure comes from false positives and threshold behaviour, not from a detail gate that hides most leaves. `nonFunctional` has 9 predicted leaves against 0 gold leaves. `target` has 8 false positives on 18 gold leaves. Those extra labels move top bands and weighted totals. Vague drafts show the clearest over-labelling. `A-vague` and `B-vague` each have 4 predicted leaves against 3 gold leaves. The model marks `What changes there` at 0.99 for "Fix ... on the ... page", which creates one `changeReq` ground and predicts `changeReq` 10 where gold expects 0.

Deep questions pass because both partial drafts share three gold-gap missing leaves (`Named cross-component consequence`, `Decision settled or delegated`, `Work order`). This is a real improvement over baseline, but the identical top three for both tasks shows limited discrimination.

Quick suggestions pass with a saturated 24/24. The top-three lists repeat across drafts. For vague drafts the top three are proof leaves. For partial, complete and enhanced drafts the top three are consequent leaves. The metric does not show whether those suggestions are the most useful next questions.

## Visualization

Not applicable. Tables and confidence intervals carry the result.

## Learnings

### What We Learned

1. **TypeSafe fixes the leaf-labelling bottleneck.** Leaf micro recall rises from 11.63% in the earlier embedding analysis to 86.05%, precision reaches 75.51%, and study-kit top-pair accuracy rises from 58.33% to 91.67%. Quick suggestions and deep questions now pass the gate.
2. **The quick score gate still fails.** Top-pair accuracy falls from 95.56% to 80.00%. Weighted-score MAE rises from 25.6 to 37.8. The failure is concentrated in `changeReq` and vague context cases.
3. **Over-labelling is the main quality defect.** `nonFunctional` produces 9 false positives and `target` produces 8. Extra labels reach the count bands and change top scores. Threshold calibration and leaf boundary criteria matter more than raw leaf recall.
4. **The contract is dramatically simpler.** Zero package dependencies replace the 508 MB embedding tree. One request uses no local vectors and no embedding lifecycle. The prototype engine holds no draft text after a map returns.
5. **Provider cost and latency are small.** 27 calls cost $0.0114 at standard price and $0.0057 at the promotional rate. Mean latency is 196.5 ms. The first live probe took 836 ms.
6. **Trigger and lifecycle behavior held.** Zero stale deliveries occurred. Edit during flight was discarded. Dispose blocked further runs and disposed the provider. The one-word negation scenario still becomes stale with no scheduled run.
7. **Calibration examples confirm the trade-off.** On 4 disjoint QUICK_SYSTEM examples, recall is 82.76% and precision is 53.33%. The labeler misses fewer leaves than the embedding MVP but over-labels.
8. **Stress block passes.** Label perturbation causes at most a 9.09% relative drop. The 20% threshold is not challenged by these seeds. The stress block is still synthetic and noisy on 8 fixtures.

### Surprising Findings

- A vague draft with only "Fix the product search on the Bean & Leaf shop page" triggers `What changes there` at 0.99. This adds a target ground the gold annotation does not expect.
- All 8 study-kit drafts now have exact `context` and `successCriterions` top scores against gold. Score misses shrink to 2 of 24, both `changeReq` on vague drafts. The 15-case cascade suite is harder and drives the gate failure.
- Deep-question treatment precision reaches 100%, but both tasks receive the same three consequent leaves. The pass does not prove per-task targeting.
- The one-call contract returns 40 answers reliably with 0 provider failures. The provider latency is small compared with the 800 ms trigger delay.

### What We Still Don't Know

- Whether a held-out calibrated threshold or a detail-applicability gate fixes `changeReq` and vague context scores without hurting recall.
- Whether the 15-case cascade truth or the orchestrator-authored study-kit gold better represents real drafts.
- Whether quick suggestions remain useful when the leaf labeler stops over-labelling `nonFunctional` and `target`.
- Whether prompt-injection text in a draft can steer TypeSafe judgments.
- Whether repeated live calls are stable enough without response caching.

## Recommendation

### Decision: Iterate

**Rationale:**
The gate fails on quick score accuracy and weighted-score MAE. Treatment beats baseline on quick suggestions and deep questions, ties on specificity, and passes stress and stale-delivery checks. The TypeSafe contract is simpler, cheaper and far more accurate at leaf level than the embedding MVP. It is not ready for production. Over-labelling in `nonFunctional` and `target`, plus threshold selection, depresses score accuracy. Do not wire the provider into quick review, deep review or the extension yet.

### If Iterating

- **What to change:** keep the one-call TypeSafe provider seam, the symbolic scorer and the existing trigger. Work on leaf precision. Test a separate calibration policy, stricter leaf criteria or a detail-applicability gate behind the same provider seam. Do not tune on the gate fixtures.
- **Next experiment:** pre-register a calibration set and held-out gate. Compare the 40-question contract with a 47-question contract that adds 7 detail-applicability questions. Keep the same four criteria and stress block.
- **Timeline:** after a new calibration set and policy are available. Do not run live product integration before then.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve this throwaway prototype and raw result on `feat/rule-tier-hierarchy` | Evaluation agent | Done |
| Record the failed gate and the over-labelling finding in the cascade plan | Evaluation agent | 2026-12-23 |
| Build a separate calibration set and held-out gate set | Owner / next cycle | To schedule |
| Test per-leaf calibration and a detail-applicability variant behind the same provider seam | Owner / next cycle | To schedule |
| Add prompt-injection and repeated-call reliability probes | Owner / next cycle | To schedule |

## Appendix

### Raw Data

- `prototype/draft-map/eval/results/results.json`
- `prototype/draft-map/eval/results/probe.json`
- `docs/measurements/draft-map-typesafe-2026-12-23/results.json`
- Fixtures: `prototype/draft-map/eval/fixtures/`
- Contract: `prototype/draft-map/typesafe-request-contract.md`
- Demo: `prototype/draft-map/logic-demo.html`

### Statistical Methodology

- Design: paired baseline and treatment per seeded draft or case.
- Provider: live TypeSafe `jev-1.16.0` with 40 Noul leaf questions, one request per draft map run.
- Intervals: Wilson 95% intervals for hit rates; bootstrap 95% intervals over per-draft means for suggestion precision and recall.
- No p-values are used as decision evidence. The fixtures are seeded and consumers are mocked. A single live run per fixture was used.
- Sample size: 8 study-kit drafts, 15 cascade truth cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios, 27 provider calls.
- Power: not powered for generalization. Results are directional risk measurements on seeded fixtures.

### Known Issues

- Gold annotations and baseline targets are orchestrator-authored from briefings, hidden tests and rubric definitions. They are not independent human truth.
- The 15-case cascade truth and the 8-draft study-kit gold disagree on vague `changeReq` expectations. The report keeps both.
- Consumer steps remain mocked. The treatment deep questions and improved prompt are not live outputs.
- Criteria and leaf definitions were authored for this prototype. No prompt tuning was performed after seeing the gate results.
- Threshold 0.7 was fixed before the full run. Per-leaf calibration is not implemented.
- Cost uses published rates read on 2026-12-23. Prices and model versions can change.
- The provider receives draft text over the network. The prototype reads the key from an explicit `.env` path and never logs it.

### Errata (2026-12-23)

- The weighted-score MAE in `scoreMetrics` summed each per-draft total inside the per-top loop and triple-counted it.
  Corrected values are 8.53 for the recorded product baseline and 12.60 for the TypeSafe treatment on the 15-case score suite.
  The study-kit gold block corrected MAE for the TypeSafe treatment is 6.25.
  The gate outcome is unchanged: quick score accuracy still fails.
- The stale-delivery count now comes from scenario outcomes instead of a hardcoded zero; it remains zero.
- Gold fixture version 1.1 and the reconciled cascade truth supersede the study-kit leaf metrics and truth-band comparisons in this report.
- Follow-up calibration iteration: `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md`.
- Follow-up reconciled evaluation: `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md`.

---

*Results documented on 2026-12-23. Decision recorded on 2026-12-23.*
