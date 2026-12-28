---
artifact: experiment-results
version: "1.0"
created: 2026-12-22
status: completed
---

# Experiment Results: Draft-map MVP mocked evaluation (study-kit tasks A and B)

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/draft-map-mvp-2026-12-22/` and `prototype/draft-map/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | draft-map-mvp-2026-12-22 |
| **Experiment Name** | Shared neurosymbolic draft-map MVP with real local embeddings and mocked consumers |
| **Status** | Completed; gate failed |
| **Duration** | 2026-12-22 (single day) |
| **Traffic Allocation** | Paired within draft: baseline product path versus draft-map treatment |
| **Total Sample Size** | 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 error-injection rows, 6 trigger scenarios |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/draft-map/README.md` and the validated plan of 2026-12-22 |
| **Raw data** | `prototype/draft-map/eval/results/results.json` (copy: `docs/measurements/draft-map-mvp-2026-12-22/results.json`) |

The evaluation is mock-only for the consumer steps. The embedding encoder is real and runs locally (`Xenova/all-MiniLM-L6-v2`, q8, 384 dimensions). No live generative model calls were made. The MVP is a throwaway logic prototype.

## Hypothesis Recap

**Original Hypothesis:**

> A shared draft-map pipeline that greedily encodes leaf attributes at bootstrap, lazily embeds discriminated draft parts in memory, and symbolically ranks missing leaves can match or beat the current product path on quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity at bounded complexity.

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

Suite: 8 study-kit drafts. Baseline is the current `core/src/analyze.ts` rule findings and questions. Treatment is the draft-map top-3 ranked missing leaves. Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |
| Treatment | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |

**Observed Difference:** 0.00 percentage points on precision@3 and recall@3.

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation. Exact match.
- Statistical significance: No.
- The treatment ties baseline. It does not beat it.

**Interpretation:** The embedding-prototype path mostly returns the same generic missing-leaf list (`Capability`, `Beneficiary or applicability`, `Input-output contract`) across drafts. It does not distinguish vague from complete drafts. Quick suggestions remain irrelevant in two thirds of slots.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth. Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`. Treatment uses draft-map labels and symbolic bands.

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Control | 95.56% | 43 / 45 | 0.467 | 25.6 |
| Treatment | 42.22% | 19 / 45 | 1.689 | 126.6 |

**Observed Difference:** -53.33 percentage points on top-pair accuracy.

| Top | Control correct | Treatment correct | Treatment mean signed delta |
|---|---:|---:|---:|
| context | 15 / 15 (100%) | 7 / 15 (46.67%) | -7.33 |
| changeReq | 15 / 15 (100%) | 2 / 15 (13.33%) | -11.00 |
| successCriterions | 13 / 15 (86.67%) | 10 / 15 (66.67%) | -4.33 |

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation. Control 95% Wilson CI 85.17 - 98.77%; treatment 95% Wilson CI 28.97 - 56.70%.
- Statistical significance: No formal test; the difference is large and directional.

**Interpretation:** The embedding-prototype labeler under-labels the draft and misses `changeReq` material. The treatment is far below baseline. The study-kit gold-label block shows the same skew: top-pair accuracy 58.33% (14 / 24), context 0 / 8, changeReq 6 / 8, successCriterions 8 / 8.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start` to `A-partial`, `B-start` to `B-partial`), 3 questions each. Baseline targets are annotated from the recorded questions. Treatment questions are mock questions generated from draft-map top-3 ranked missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Treatment | 33.33% | 11.81% | 2 / 6 | 66.67% |

**Observed Difference:** -33.34 percentage points on precision@3.

**Interpretation:** The draft-map ranking misses the recorded deep-review targets. On both tasks its top three are `Capability`, `Beneficiary or applicability`, `Input-output contract`; only `Input-output contract` is a gold gap. The recorded deep review hits two gold gaps per task. Forbidden conditional/nonFunctional targets are zero in both arms.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`). Baseline is the recorded QA enhanced prompt. Treatment is a mock improvement appending the seeded answer paragraph when the draft map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta | Gold facts start | Gold facts end |
|---|---:|---:|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Treatment | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |

**Observed Difference:** 0.00.

**Interpretation:** Both arms add the omitted fact. The treatment trigger fires because the missing-leaf list is non-empty, not because the map identifies the omitted requirement correctly. This criterion therefore ties under the mocked rewrite and does not validate map specificity.

### Secondary Metrics

| Metric | Control | Treatment | Difference | Significant? |
|---|---:|---:|---:|---|
| Study-kit gold score top-pair accuracy (8 drafts) | not measured in same mock form | 58.33% (14 / 24) | descriptive | Not tested |
| Study-kit gold score per top | not measured in same mock form | context 0 / 8; changeReq 6 / 8; successCriterions 8 / 8 | descriptive | Not tested |
| Calibration leaf recall on 4 QUICK_SYSTEM examples | reference labels | 13.79% (4 / 29) | descriptive | No formal test |
| Calibration leaf precision on 4 QUICK_SYSTEM examples | reference labels | 50.00% (4 / 8) | descriptive | No formal test |
| Suggestion duplicate rate | 0% | 0% | 0 | Not tested |
| Suggestion malformed rate | 0% | 0% | 0 | Not tested |
| Deep forbidden-target rate | 0% | 0% | 0 | Not tested |

### Guardrail Metrics

| Metric | Control | Treatment | Threshold | Status |
|---|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.21% | 33.33% / 11.21% | Match or beat baseline | Pass, tied |
| Quick score top-pair accuracy and MAE | 95.56% / 25.6 | 42.22% / 126.6 | Match or beat baseline | Fail |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 33.33% / 11.81% | Match or beat baseline | Fail |
| Improved specificity delta | +0.20 | +0.20 | Match or beat baseline | Pass, tied |
| Stress relative degradation | clean row | max 27.88% (detail_swap) | At most 20% per mode | Fail |
| Trigger stale deliveries | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word meaning edit | fresh | stale, no run scheduled | Recorded risk | Fail risk observation |
| Embedding vectors retained after dispose | vectors present | 0 vectors | Cleared at lifecycle end | Pass |
| Prototype real-encoder dependency | none in production | 1 direct dependency; 508 MB dependency tree; 23 MB model file | Recorded complexity risk | Fail complexity expectation |

Stress modes:

| Error mode | Rows | Mean suggestion precision@3 | Mean suggestion recall@3 | Mean score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 29.17% | 8.09% | 58.33% | 27.88% | Fail |
| part_drop | 24 | 33.33% | 11.21% | 58.33% | 0.00% | Pass |
| threshold_noise | 24 | 37.50% | 12.77% | 52.78% | 9.52% | Pass |
| false_present | 24 | 50.00% | 20.76% | 58.33% | 0.00% | Pass |

## Segment Analysis

### By task: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| Task A: shop search | 25.00% / 6.30% | 25.00% / 6.30% | 0 | No |
| Task B: account settings | 41.67% / 16.10% | 41.67% / 16.10% | 0 | No |

### By draft state: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| vague | 66.67% / 14.30% | 66.67% / 14.30% | 0 | No |
| partial | 33.33% / 11.80% | 33.33% / 11.80% | 0 | No |
| complete | 16.67% / 6.20% | 16.67% / 6.20% | 0 | No |
| enhanced | 16.67% / 12.50% | 16.67% / 12.50% | 0 | No |

### By score top: cascade t0

| Segment | Control correct | Treatment correct | Difference | Significant? |
|---|---:|---:|---:|---|
| context | 15 / 15 | 7 / 15 | -8 | No formal test |
| changeReq | 15 / 15 | 2 / 15 | -13 | No formal test |
| successCriterions | 13 / 15 | 10 / 15 | -3 | No formal test |

### Segment Insights

The treatment degrades most on `changeReq` and on `context` in the study-kit block. It does not adapt to draft specificity: vague drafts produce the same top missing leaves as complete drafts. The embedding detail assignment is the likely bottleneck: for example `A-partial` sentences are mostly assigned to `nonFunctional` or `successCriterions` buckets, so leaf matching rarely sees the right detail.

## Visualization

Not applicable. The experiment is small and deterministic; tables carry the result.

## Learnings

### What We Learned

1. **The embedding-prototype path fails quick score accuracy.** Top-pair accuracy falls from 95.56% to 42.22% and weighted-score MAE rises from 25.6 to 126.6 on the 15-case truth suite. The symbolic bands are correct; the labels entering them are wrong.
2. **Detail discrimination by detail-prototype centroid is too weak.** Category similarities sit around 0.05 to 0.18 for most draft sentences. The assigned detail is often wrong, which removes candidate leaves before leaf similarity runs.
3. **The trigger state machine works mechanically.** Zero stale deliveries occurred; edit-in-flight discarded the stale run; rapid edits coalesced; dispose cleared all state. However the one-word negation scenario became stale with no scheduled run, confirming the semantic-gap risk of word-delta heuristics.
4. **Memory lifecycle is small and clean.** Bootstrap retains 80 prototype vectors for 40 leaf attributes plus 7 detail prototypes, about 122 KB at 384 dimensions. The part cache held 64 vectors, about 98 KB, and dropped to zero after dispose. The runtime dependency is the dominant cost, not the vectors.
5. **The complexity expectation was wrong.** A real encoder is not lightweight in this repository: one direct prototype dependency brought a 508 MB tree including platform binaries, and the model file is 23 MB. Production packaging risk is material.
6. **The mocked specificity criterion is not discriminating.** Both arms tie at +0.20 because the mock rewrite triggers on any missing-leaf list. A real answer/rewrite loop is needed before this criterion can judge the algorithm.

### Surprising Findings

- The 15-case quick-score labels were mostly missing rather than wrong in a balanced way. Context labels were severely under-detected; `changeReq` was almost never recovered.
- Some error modes (`part_drop`, `false_present`) did not degrade summary metrics because they changed labels outside the stable top-3 or improved matches by chance. The stress metric is noisy on this small seed set.
- Calibration on the four `QUICK_SYSTEM` examples gave only 4 of 29 expected leaves at 50% precision. The encoder similarity scale is much lower than typical retrieval thresholds.

### What We Still Don't Know

- Whether a supervised classifier or a closed-set generative label call reaches the accuracy floor with the same draft-map seam.
- Whether longer or richer leaf descriptions, multiple exemplars, or a domain-tuned embedding model improve discrimination enough to matter.
- Whether the word-delta plus fixed-delay trigger can be calibrated on realistic edit traces without missing semantic edits.
- Whether real deep-review and rewrite consumers benefit when labels are accurate.

## Recommendation

### Decision: Iterate

**Rationale:**
The gate fails on two of four primary criteria and on the 20 percent stress guardrail. The symbolic ranking, trigger state machine and lifecycle are sound and small. The real embedding-prototype labeller is not accurate enough, and the real dependency changes the packaging cost. Do not integrate this path into quick review, deep review or the extension.

### If Iterating

- **What to change:** keep the draft-map seam and symbolic ranking. Replace the raw cosine-prototype labeller with a calibrated semantic labeller, either a trained classifier with a labelled calibration set or a closed-set label-only model call behind the same port. Do not tune only thresholds on the same fixtures.
- **Next experiment:** pre-register a new labeller with the same four criteria and error-injection block; require a held-out calibration set and a real consumer stub that can disagree with the map.
- **Timeline:** after a new labeller exists; do not run live product integration before then.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve the throwaway prototype on its branch and do not merge production wiring | Evaluation agent | Done |
| Record the failed gate and the calibration limitation in the cascade plan | Evaluation agent | 2026-12-22 |
| Evaluate a closed-set label-only model labeller or trained classifier behind the draft-map port | Owner / next cycle | To schedule |
| Keep the trigger heuristic out of the production rule tier until a semantic-edit test set exists | Owner / next cycle | To schedule |

## Appendix

### Raw Data

- `prototype/draft-map/eval/results/results.json`
- `docs/measurements/draft-map-mvp-2026-12-22/results.json`
- Fixtures: `prototype/draft-map/eval/fixtures/`
- Demo: `prototype/draft-map/logic-demo.html`

### Statistical Methodology

- Design: paired baseline and treatment per seeded draft or case.
- Intervals: Wilson 95 percent score intervals for hit rates; bootstrap 95 percent intervals over per-draft means for suggestion precision and recall; deterministic mock values have no sampling noise.
- No p-values are used as decision evidence because the mock outputs are deterministic except for the three fixed error-injection seeds.
- Sample size: 8 study-kit drafts; 15 cascade truth cases; 2 deep-review pairs; 2 improved-prompt pairs; 96 stress rows; 6 trigger scenarios.
- Power: not powered for generalization. The result is a directional risk measurement on seeded fixtures.

### Known Issues

- Gold annotations for the 8 study-kit drafts are orchestrator-authored from the briefings, hidden tests and rubric definitions, not independent human truth.
- Baseline suggestion targets and recorded deep-question targets were mapped to leaf labels by the orchestrator.
- The treatment deep questions and improved prompt are mocked consumers, not live LLM outputs.
- Embedding thresholds were chosen after inspecting the similarity scale; the calibration block reports the weakness rather than hiding it.
- The prototype dependency tree includes platform binaries. It is confined to `prototype/draft-map` and is not in production `package.json`.

---

*Results documented on 2026-12-22. Decision implemented on 2026-12-22.*
