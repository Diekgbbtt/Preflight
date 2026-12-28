---
artifact: experiment-results
version: "1.0"
created: 2026-12-22
status: completed
---

# Experiment Results: Draft-map shallow-head labeller (study-kit tasks A and B)

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/draft-map-shallow-heads-2026-12-22/` and `prototype/draft-map/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | draft-map-shallow-heads-2026-12-22 |
| **Experiment Name** | Two-phase draft-map labeller with lazy local part embeddings and 49 shallow heads |
| **Status** | Completed; gate failed |
| **Duration** | 2026-12-22 (single day) |
| **Traffic Allocation** | Paired within draft: baseline product path versus draft-map treatment; flat-head ablation on the same suites |
| **Total Sample Size** | 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios; part corpus of 385 rows (220 train, 81 calibration, 84 test) |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/draft-map/README.md` and the validated plan of 2026-12-22 |
| **Raw data** | `prototype/draft-map/eval/results/results.json` (copy: `docs/measurements/draft-map-shallow-heads-2026-12-22/results.json`) |

The evaluation is mock-only for the consumer steps. The embedding encoder is real and runs locally (`Xenova/all-MiniLM-L6-v2`, q8, 384 dimensions), and the 49 shallow heads are trained locally from the frozen part corpus. No live generative model calls were made. The prototype is throwaway and has no production wiring.

## Hypothesis Recap

**Original Hypothesis:**

> A two-phase draft-map labeller that lazily embeds draft parts once with a local encoder and scores them with 49 shallow hierarchical heads, soft gating and three-state leaf targets can match or beat the current product path on quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity at bounded complexity.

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
| Treatment | 37.50% | 11.21% | 9 / 24 | 12.50 - 62.50% | 4.34 - 20.54% |

**Observed Difference:** +4.17 percentage points on precision@3 and 0.00 percentage points on recall@3.

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation. Directional only.
- Statistical significance: No.
- The treatment matches or beats baseline on precision and ties on recall, so this criterion passes.

**Interpretation:** The pass is narrow. Only `B-partial` improves (precision 100.00% versus 33.33%; recall 37.50% versus 12.50%), while `B-enhanced` regresses to 0% from 33.33%. The other six drafts tie. Six of eight drafts still return the same generic top-3 list dominated by `Capability`, `Beneficiary or applicability` and `Input-output contract`.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth. Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`. Treatment uses draft-map labels and symbolic bands.

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Control | 95.56% | 43 / 45 | 0.467 | 25.6 |
| Treatment | 28.89% | 13 / 45 | 2.111 | 162.0 |

**Observed Difference:** -66.67 percentage points on top-pair accuracy.

| Top | Control correct | Treatment correct | Treatment mean signed delta |
|---|---:|---:|---:|
| context | 15 / 15 (100.00%) | 4 / 15 (26.67%) | -10.67 |
| changeReq | 15 / 15 (100.00%) | 2 / 15 (13.33%) | -12.00 |
| successCriterions | 13 / 15 (86.67%) | 7 / 15 (46.67%) | -8.33 |

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation.
- Control 95% Wilson CI: 85.17 - 98.77%; treatment 95% Wilson CI: 17.73 - 43.37%.
- Statistical significance: No formal test; the gap is large and directional.

**Interpretation:** The labeller under-labels almost every case. Eight of 15 cases score zero on context and changeReq, including mid and strong drafts such as `catalog-mid`, `gaps-fold`, `rules-benchmark` and `delegation-strong`. The flat ablation scores slightly better than the hierarchical path (37.78%, MAE 139.2), but it also fails badly. On the 8 study-kit gold drafts the treatment reaches 58.33% top-pair accuracy (14 / 24) and MAE 129.75, with context 5 / 8, changeReq 5 / 8 and successCriterions 4 / 8.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start` to `A-partial`, `B-start` to `B-partial`), 3 questions each. Baseline targets are annotated from the recorded questions. Treatment questions are mock questions generated from draft-map top-3 ranked missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Treatment | 66.67% | 24.31% | 4 / 6 | 33.33% |

**Observed Difference:** 0.00 percentage points on precision@3 and +0.70 percentage points on recall@3.

**Interpretation:** The criterion passes by a precision tie and a small recall edge. Task A loses ground (one hit versus two), while Task B gains one hit. The treatment returns the same generic top-3 on Task A and a stronger footprint list on Task B. Forbidden conditional and nonFunctional targets remain zero in both arms.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`). Baseline is the recorded QA enhanced prompt. Treatment is a mock improvement appending the seeded answer paragraph when the draft map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta | Gold facts start | Gold facts end |
|---|---:|---:|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Treatment | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |

**Observed Difference:** 0.00.

**Interpretation:** Both arms add the omitted fact. The treatment trigger fires because the missing-leaf list is non-empty, not because the map identifies the omitted requirement correctly. This criterion ties under the mocked rewrite and does not validate map specificity.

### Secondary Metrics

Part-level test split: 84 held-out corpus rows, evaluated once after calibration on the calibration split.

| Metric | Control or calibration | Treatment | Difference | Significant? |
|---|---:|---:|---:|---|
| Held-out leaf micro P / R / F1 | flat ablation 36.88% / 64.13% / 46.83% | 48.57% / 55.43% / 51.78% | +4.95 pp F1 | Descriptive |
| Held-out leaf macro F1 (40 labels) | flat ablation 45.89% | 47.86% | +1.97 pp | Descriptive |
| Held-out detail micro F1 | same heads 58.99% | 58.99% | 0 | Descriptive |
| Held-out top micro F1 | same heads 66.21% | 66.21% | 0 | Descriptive |
| Held-out conditional leaf F1 (support 46) | full leaf model | 55.93% | descriptive | Descriptive |
| Held-out non-conditional leaf F1 (support 46) | full leaf model | 45.57% | descriptive | Descriptive |
| Held-out leaf calibration Brier / ECE | full leaf model | 0.0402 / 0.1136 | descriptive | Descriptive |
| Hierarchy parent support | flat ablation 59.38% | 78.10% (82 / 105) | +18.72 pp | Descriptive |
| Fallback-path fires | 0 | 0 | 0 | Descriptive |
| Calibration leaf micro F1 (81 rows) | flat 50.83% | 60.00% | +9.17 pp | Descriptive |
| Study-kit gold score top-pair | not measured in same mock form | 58.33% (14 / 24) | descriptive | Not tested |
| QUICK_SYSTEM inspection leaf recall | reference labels | 20.69% (6 / 29) | descriptive | No formal test |
| QUICK_SYSTEM inspection leaf precision | reference labels | 50.00% (6 / 12) | descriptive | No formal test |
| Suggestion duplicate rate | 0% | 0% | 0 | Not tested |
| Suggestion malformed rate | 0% | 0% | 0 | Not tested |
| Deep forbidden-target rate | 0% | 0% | 0 | Not tested |

The hierarchy helps part-level leaf precision and macro F1 over the flat ablation. It reduces fired leaves from 160 to 105 on test, but it also lowers leaf recall from 64.13% to 55.43%. Top heads reach 66.21% micro F1 on held-out parts. Detail heads reach 80.00% recall but only 46.72% precision. On the test split, 10 of 40 leaves have zero F1: `Source of truth`, `Workflow position`, `Platform or environment fact`, `Current behaviour or existing parts`, `Contextual invariant`, `Named cross-component consequence`, `Decision settled or delegated`, `Work order`, `Outcome statement` and `Conditional behaviour with result`.

### Guardrail Metrics

| Metric | Control | Treatment | Threshold | Status |
|---|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.21% | 37.50% / 11.21% | Match or beat baseline | Pass |
| Quick score top-pair accuracy and MAE | 95.56% / 25.6 | 28.89% / 162.0 | Match or beat baseline | Fail |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 66.67% / 24.31% | Match or beat baseline | Pass |
| Improved specificity delta | +0.20 | +0.20 | Match or beat baseline | Pass, tied |
| Stress relative degradation | clean row | max 28.57% (`part_drop`) | At most 20% per mode | Fail |
| Trigger stale deliveries | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word meaning edit | fresh | stale, no run scheduled | Recorded risk | Fail risk observation |
| Model and part vectors retained after dispose | parameters and parts present | 0 parameters, 0 part vectors | Cleared at lifecycle end | Pass |
| Prototype real-encoder dependency | none in production | 1 direct dependency; 508 MB dependency tree; 23 MB model cache | Recorded complexity risk | Recorded |

Stress modes:

| Error mode | Rows | Mean suggestion precision@3 | Mean suggestion recall@3 | Mean score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 37.50% | 11.21% | 58.33% | 0.00% | Pass |
| part_drop | 24 | 37.50% | 11.21% | 41.67% | 28.57% | Fail |
| threshold_noise | 24 | 34.72% | 10.17% | 55.56% | 9.29% | Pass |
| false_present | 24 | 45.83% | 13.49% | 62.50% | 0.00% | Pass |

## Segment Analysis

### By task and draft state: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| Task A: shop search | 25.00% / 6.35% | 25.00% / 6.35% | 0 | No |
| Task B: account settings | 41.67% / 16.07% | 50.00% / 16.07% | +8.33 pp precision | No |
| vague | 66.67% / 14.29% | 66.67% / 14.29% | 0 | No |
| partial | 33.33% / 11.81% | 66.67% / 24.31% | +33.33 pp precision | No |
| complete | 16.67% / 6.25% | 16.67% / 6.25% | 0 | No |
| enhanced | 16.67% / 12.50% | 0.00% / 0.00% | -16.67 pp precision | No |

### By score top: cascade t0

| Segment | Control correct | Treatment correct | Difference | Significant? |
|---|---:|---:|---:|---|
| context | 15 / 15 | 4 / 15 | -11 | No formal test |
| changeReq | 15 / 15 | 2 / 15 | -13 | No formal test |
| successCriterions | 13 / 15 | 7 / 15 | -6 | No formal test |

### By study-kit draft: treatment score versus gold

| Draft | State | Treatment tops (context / changeReq / successCriterions) | Treatment total | Gold total |
|---|---|---|---:|---:|
| A-vague | vague | 0 / 0 / 0 | 0 | 13 |
| A-partial | partial | 0 / 0 / 0 | 0 | 88 |
| A-complete | complete | 0 / 0 / 0 | 0 | 88 |
| A-enhanced | enhanced | 15 / 10 / 15 | 63 | 88 |
| B-vague | vague | 10 / 0 / 0 | 13 | 13 |
| B-partial | partial | 15 / 0 / 0 | 19 | 88 |
| B-complete | complete | 15 / 10 / 0 | 44 | 88 |
| B-enhanced | enhanced | 15 / 10 / 20 | 69 | 88 |

### Segment Insights

The suggestion pass comes from one improved partial draft (`B-partial`) and one enhanced regression (`B-enhanced`). The treatment does not distinguish vague from complete drafts across most of the suite. The score failure is concentrated in context and changeReq. The flat ablation is even better on end-to-end score accuracy despite worse held-out leaf F1. That gap points to recall: the hierarchical gate removes noisy leaf fires but also removes true leaves needed to reach the symbolic bands. On held-out parts, `taskContext` is the weakest detail at 35.71% F1. The decision and work-order leaves under `consequents` also fail to fire.

## Visualization

Not applicable. The experiment is small and deterministic; tables carry the result.

## Learnings

### What We Learned

1. **Shallow heads learn the corpus but not real drafts.** Held-out part-level leaf F1 is 51.78% micro and 47.86% macro after calibration. The 8 study-kit drafts and 15 cascade cases show much lower end-to-end agreement. The corpus uses parallel templates across ten synthetic domains, so the test score is an optimistic proxy.
2. **Soft gating improves part precision at the cost of recall.** Against the flat ablation, test leaf precision rises from 36.88% to 48.57% and parent support rises from 59.38% to 78.10%. Leaf recall falls from 64.13% to 55.43%, and end-to-end quick score accuracy falls from 37.78% to 28.89%. The symbolic score needs recall to reach the right bands.
3. **The top and detail heads are reasonable priors but do not fix labels.** Test top heads reach 66.21% micro F1 and detail heads reach 80.00% recall. Top scores remain symbolic through `deriveTops`, so top accuracy still depends on leaf recall. Ten leaves have zero F1 on test, mostly in `taskContext`, decision footprint and proof kinds.
4. **The fallback path did not fire.** No calibrated part used the standalone raw-probability fallback at threshold 0.8. The fallback branch adds complexity without measured value on this corpus.
5. **Lifecycle is clean and small.** The trained model has 18,865 parameters (about 75 KB), and the part cache held 64 vectors (about 98 KB) before dispose. Both drop to zero after dispose. The real encoder remains the dominant cost at 508 MB of prototype dependencies and 23 MB of model cache.
6. **The trigger and stress problems remain.** Trigger simulation keeps zero stale deliveries, but the one-word negation case still becomes stale with no scheduled run. `part_drop` causes a 28.57% relative score-accuracy drop in equal-weight error-injection rows, above the 20% guardrail.

### Surprising Findings

- **Gating helps calibration and hurts the end-to-end score.** The hierarchical model beats the flat ablation on held-out leaf F1, yet loses 8.89 percentage points on cascade top-pair accuracy. This is evidence that part-level F1 is not the right sole proxy for the downstream symbolic scoring path.
- **The baseline sits at the structural ceiling of the suite.** Two v3h truth bands are unreachable by symbolic `deriveTops` (context 5 for `guessed-file`, successCriterions 10 for `rules-benchmark`). That caps top-pair accuracy at 43 / 45 = 95.56%, which equals the recorded baseline. A perfect symbolic labeller could not beat the baseline on this suite.
- **One `false_present` stress mode improves results.** Mean suggestion precision rises to 45.83% and score accuracy to 62.50% on `false_present` rows. Small seeded stress suites make single-mode movements noisy.
- **A single training row can shift end-to-end results.** Replacing one training sentence and several duplicated heading rows moved quick score treatment from 31.11% to 28.89%. The model is unstable on a 220-row corpus.

### What We Still Don't Know

- Whether a larger, realistic and independently labelled corpus can make shallow heads match the baseline.
- Whether a deterministic rule tier re-anchored to the layered rubric can agree with the 15-case truth without any learned labeller.
- Whether a closed-set label-only model call behind the draft-map seam can meet the latency, privacy and cost constraints.
- Whether real deep-review and rewrite consumers benefit when labels are accurate. The mocked specificity check still cannot discriminate.
- How to calibrate the trigger heuristic against semantic edit traces so negation edits always schedule a run.

## Recommendation

### Decision: Kill

**Rationale:**
The shallow-head labeller fails the gate on quick score accuracy and on the stress guardrail. Quick score top-pair accuracy falls from 95.56% to 28.89% and weighted-score MAE rises from 25.6 to 162.0. The model is brittle on templatic training data and misses common leaves on real drafts. The hierarchy, lifecycle and calibration harness are sound, but they do not close the accuracy gap. Do not integrate this labeller into quick review, deep review, the extension or production code.

### If Killing

- **Why:** The treatment is far below the baseline on the highest-weight criterion after local supervised training. The prototype adds 508 MB of dependencies, and the mocked consumers cannot validate the downstream benefit.
- **Learnings to preserve:** The 49-head layout, three-state conditional masking, calibration procedure and lifecycle measurement are reusable. Keep the symbolic `deriveTops` and `rankMissingLeaves` path. Keep the finding that parent gating trades recall for precision and that part-level F1 is not a sufficient proxy for symbolic score accuracy.
- **Alternative approaches:** Re-anchor the deterministic rule tier to the layered rubric and measure rule suggestions on the rules benchmark. Only revisit a learned labeller with a large, realistic, independently labelled corpus and a consumer stub that can disagree with the map.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve the throwaway prototype on its branch; do not merge production wiring | Evaluation agent | Done |
| Record the failed gate and learnings in the results report | Evaluation agent | 2026-12-22 |
| Amend the cascade spec and glossary so the rule tier aligns to the layered rubric | Evaluation agent | 2026-12-22 |
| Do not open a new ticket and do not run live product integration for this path | Owner | Done |

## Appendix

### Raw Data

- `prototype/draft-map/eval/results/results.json`
- `docs/measurements/draft-map-shallow-heads-2026-12-22/results.json`
- Training corpus: `prototype/draft-map/eval/fixtures/part-corpus.json`
- Fixtures: `prototype/draft-map/eval/fixtures/`
- Demo: `prototype/draft-map/logic-demo.html`

### Statistical Methodology

- Design: paired baseline and treatment per seeded draft or case.
- Intervals: Wilson 95 percent score intervals for score hit rates; bootstrap 95 percent intervals over per-draft means for suggestion precision and recall. Deterministic mock values have no sampling noise.
- No p-values are used as decision evidence because the mock outputs are deterministic except for the three fixed error-injection seeds.
- Sample size: 8 study-kit drafts; 15 cascade truth cases; 2 deep-review pairs; 2 improved-prompt pairs; 96 stress rows; 6 trigger scenarios; 385 part-corpus rows.
- Split: frozen train 220, calibration 81, test 84. The splits are disjoint with no duplicate ids or texts. The leakage check compares 385 rows against 148 reference sentence pieces from 35 evaluation references and finds zero exact or near matches over 0.7 Jaccard.
- Training: deterministic multi-head logistic regression with Adam, 1200 iterations, learning rate 0.05, balanced positive weights. The L2 grid [0.005, 0.01, 0.03] selected 0.005 on calibration macro F1. Threshold search evaluated 224 gating combinations on calibration only. Model hash: `72154bf16d8d279c16c8671415e5ec5cee16d80c078514bc43371e69db7376a0`.
- Policy: `alphaDetail=0.3`, `alphaTop=0.25`, `leafThreshold=0.5`, `fallbackThreshold=0.8`, `detailThreshold=0.45`, `topThreshold=0.45`. Flat ablation threshold: 0.45.
- Power: not powered for generalization. The result is a directional risk measurement on seeded fixtures.

### Known Issues

- The part corpus is synthetic and templatic. Its train, calibration and test splits share sentence structures across domains. Held-out part-level metrics are therefore optimistic proxies for real drafts.
- Gold annotations for the 8 study-kit drafts are orchestrator-authored from the briefings, hidden tests and rubric definitions, not independent human truth.
- Baseline suggestion targets, recorded deep-question targets and the v3h cascade truth were mapped or authored by the orchestrator.
- The treatment deep questions and improved prompt are mocked consumers, not live LLM outputs.
- The cascade truth has two bands unreachable by symbolic `deriveTops`, capping any symbolic labeller at 43 / 45 = 95.56% on this suite.
- Error-injection rows use equal weights across modes and three fixed seeds, so single-mode movement is noisy.
- The prototype dependency tree includes platform binaries. It is confined to `prototype/draft-map` and is not in production `package.json`.

---

*Results documented on 2026-12-22. Decision implemented on 2026-12-22.*
