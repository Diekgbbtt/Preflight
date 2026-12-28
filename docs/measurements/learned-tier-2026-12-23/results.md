---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: Learned shallow-head tier with deterministic rule-tier fallback

Status note (2026-12-28): The activation decision in this report is historical.
ADR 0010 promotes the learned tier into product source and extension packaging.
The measured results stay unchanged.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/learned-tier-2026-12-23/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-2026-12-23 |
| **Experiment Name** | Local MiniLM embeddings plus 49 calibrated shallow heads with deterministic rule-tier fallback |
| **Status** | Completed; mock gate passed via fallback; adoption guard failed; production not ready |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired within draft and case: product baseline and deterministic rule-tier reference versus learned pure, hybrid and fallback arms |
| **Total Sample Size** | 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios, 4 QUICK examples; constructive corpus 8,450 rows (5,070 train, 1,690 calibration, 1,690 test) |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/learned-tier/README.md`, the delivery plan and ADR 0006 |
| **Raw data** | `prototype/learned-tier/eval/results/results.json` (copy: `docs/measurements/learned-tier-2026-12-23/results.json`) |

The evaluation is mock-only for the consumer steps.
The embedding encoder is real and runs locally on CPU (`Xenova/all-MiniLM-L6-v2`, q8, 384 dimensions), and the 49 shallow heads are trained locally from the frozen corpus.
No live generative model calls were made.
The prototype is throwaway and `core`, the extension and the hook are untouched.

## Hypothesis Recap

**Original Hypothesis:**

> A local embedding plus 49 shallow-head labeller with calibrated leaf decisions and deterministic rule-tier fallback can match or beat both the current product path and the deterministic rule-tier reference on the shared evaluation gate at bounded complexity.

**Success Criteria:**

- The original six gate checks match or beat the current product path.
- Stricter checks match or beat the deterministic rule-tier reference on suggestions, score accuracy, deep questions, specificity, stress and trigger freshness.
- Error injection stays within 20 percent relative degradation.
- Trigger simulation has zero stale deliveries.
- The learned heads resolve a meaningful share of evaluation drafts without fallback and clear the deployment adoption guard.
- The learned tier stays local, keeps vectors in memory only and clears model and vectors on dispose.

## Results

### Primary Metric: Quick suggestions relevance

Suite: 8 study-kit drafts.
Baseline is the current `core/src/analyze.ts` `analyzeRules()` findings and questions.
Rule-tier reference and primary treatment are the top-3 ranked missing leaves; the primary treatment falls back on all 8 drafts.
Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control (product baseline) | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |
| Rule-tier reference | 95.83% | 39.21% | 23 / 24 | 87.50 - 100.00% | 28.94 - 51.12% |
| Primary (pure plus fallback) | 95.83% | 39.21% | 23 / 24 | 87.50 - 100.00% | 28.94 - 51.12% |
| Pure no fallback | 79.17% | 35.86% | 19 / 24 | 54.17 - 95.83% | 18.90 - 53.35% |
| Hybrid no fallback | 83.33% | 34.30% | 20 / 24 | 66.67 - 100.00% | 22.77 - 48.14% |

**Observed Difference:** Primary versus product baseline is +62.50 percentage points precision@3 and +28.00 percentage points recall@3.
Primary equals the rule-tier reference because all 8 study drafts fall back.

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation.
- Statistical significance: No.
- The primary ties the rule-tier reference and beats the product baseline, so the criterion passes.

**Interpretation:** The learned heads alone still fall short on real study-kit drafts (79.17% pure precision@3, 83.33% hybrid).
The primary passes by switching to the deterministic rule-tier labels on all 8 drafts.
`B-enhanced` remains the one miss in the fallback list because the missed `Source of truth` leaf occupies a slot.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth.
Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`.
Rule-tier reference uses exact symbolic `deriveTops` from the deterministic prototype.
Primary is the pure learned tier with fallback; all 15 cases fall back.

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Control (recorded product) | 95.56% | 43 / 45 | 0.467 | 8.53 corrected (25.6 reported historically) |
| Rule-tier reference | 100.00% | 45 / 45 | 0.200 | 3.73 |
| Primary (pure plus fallback) | 100.00% | 45 / 45 | 0.200 | 3.73 |
| Pure no fallback | 37.78% | 17 / 45 | 1.889 | 48.93 |
| Hybrid no fallback | 46.67% | 21 / 45 | 1.489 | 38.00 |
| Pure flat heads no fallback | 42.22% | 19 / 45 | 1.778 | 44.73 |

**Observed Difference:** Primary versus product baseline is +4.44 percentage points top-pair accuracy and -4.80 corrected weighted-score MAE.
Primary equals the rule-tier reference exactly.

| Top | Control correct | Rule-tier / primary correct | Primary mean signed delta |
|---|---:|---:|---:|
| context | 15 / 15 (100.00%) | 15 / 15 (100.00%) | +1.67 |
| changeReq | 15 / 15 (100.00%) | 15 / 15 (100.00%) | -0.67 |
| successCriterions | 13 / 15 (86.67%) | 15 / 15 (100.00%) | +0.67 |

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation.
- Statistical Significance: No formal test; primary meets the recorded baseline and ties the deterministic reference.
- Errata: earlier prototype harnesses summed weighted-score difference inside the per-top loop and triple-counted it.
  Corrected weighted-score MAE is 8.53 for the recorded product baseline and 3.73 for the rule-tier reference; earlier reports showed 25.6 and 11.2.
  The gate direction is unchanged.

**Interpretation:** The learned heads do not transfer to the frozen cascade cases without fallback: top-pair accuracy is 37.78% pure and 46.67% hybrid.
The primary gate score comes from the deterministic rule-tier fallback on all 15 cases.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start` to `A-partial`, `B-start` to `B-partial`), 3 questions each.
Baseline targets are annotated from the recorded questions.
Treatment questions are deterministic questions generated by `prototype/learned-tier/consumers.mjs` from the map's top-3 missing leaves.
Primary falls back on both drafts.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Rule-tier reference | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Primary (pure plus fallback) | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Pure no fallback | 100.00% | 35.42% | 6 / 6 | 0.00% |
| Hybrid no fallback | 100.00% | 35.42% | 6 / 6 | 0.00% |

**Observed Difference:** Primary versus baseline is +33.33 percentage points precision@3 and +11.81 percentage points recall@3.

**Interpretation:** Both partial drafts fall back to the rule-tier map and its top-3 rank is `Named cross-component consequence`, `Decision settled or delegated` and `Work order`.
The metric does not discriminate the learned heads: even the no-fallback arms hit the same targets through the generic footprint ranking.
The questions are deterministic mock output, not a live deep-review consumer.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`).
Baseline is the recorded QA enhanced prompt.
Treatment appends the seeded answer paragraph when the map reports any seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta | Gold facts start | Gold facts end |
|---|---:|---:|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Rule-tier reference | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Primary (pure plus fallback) | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Pure no fallback | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Hybrid no fallback | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |

**Observed Difference:** 0.00.

**Interpretation:** Both partial drafts trigger the mock improvement through a list-membership check and satisfy the criterion by a tie.
A stricter top-1 trigger fires for Task B only, so the metric still does not validate targeted specificity.
No live rewrite consumer was called.

### Secondary Metrics: part-level and ablation quality

Held-out test split: 1,690 domain-disjoint rows, evaluated once after calibration on the calibration split.

| Metric | Pure hierarchical | Hybrid hierarchical | Pure flat heads | Hybrid flat heads |
|---|---:|---:|---:|---:|
| Held-out leaf micro precision | 75.56% | 74.32% | 73.10% | 73.85% |
| Held-out leaf micro recall | 75.26% | 85.51% | 76.59% | 83.26% |
| Held-out leaf micro F1 | 75.41% | 79.53% | 74.80% | 78.27% |
| Held-out leaf macro F1 | 78.23% | 84.68% | 77.12% | 82.82% |
| Held-out conditional leaf F1 | 82.65% | 84.00% | 78.40% | 78.88% |
| Held-out non-conditional leaf F1 | 70.97% | 76.67% | 72.64% | 77.87% |
| Held-out detail micro F1 | 71.02% | 82.70% | 71.02% | 82.70% |
| Held-out top micro F1 | 76.09% | 84.48% | 76.09% | 84.48% |
| Held-out leaf calibration Brier | 0.0398 | 0.0287 | 0.0347 | 0.0233 |
| Held-out leaf calibration ECE | 0.0805 | 0.0486 | 0.0755 | 0.0416 |
| Parent support rate for fired leaves | 86.39% | 86.13% | n/a | n/a |

Corpus and calibration:

| Item | Value |
|---|---:|
| Corpus rows | 8,450 |
| Train / calibration / test rows | 5,070 / 1,690 / 1,690 |
| Domains in train / calibration / test | 15 / 5 / 5 |
| Duplicate IDs / texts / domain overlap | 0 / 0 / none |
| Leakage exact / near matches over 0.7 Jaccard | 0 / 0 |
| Minimum leaf support train / calibration / test | 60 / 20 / 20 |
| Row origins: leaf / combo / realistic / vague | 4,000 / 650 / 3,500 / 300 |
| Selected L2, pure / hybrid | 0.0005 / 0.0005 |
| Selected alphaDetail / alphaTop, both | 0.30 / 0.15 |
| Selected global leaf threshold, both | 0.65 |
| Calibrated fallback threshold, pure / hybrid | 0.95 / 0.95 |
| Calibration coverage at fallback threshold, pure / hybrid | 24.02% / 42.49% |
| Kept-row exact accuracy on calibration, pure / hybrid | 89.90% / 80.92% |
| Kept leaf micro F1 on calibration, pure / hybrid | 95.45% / 91.69% |
| Zero-F1 leaves on test, pure / hybrid | 0 / 0 (previously 10) |

Lowest pure held-out leaf F1 values: `Affected area` 0.4804, `Scalability or capacity obligation` 0.5250, `What changes there` 0.5593 and `Stated assumption` 0.5833.
Lowest hybrid values: `Compatibility or portability obligation` 0.4706, `Affected area` 0.5134 and `Source of truth` 0.5862.

### Secondary Metrics: calibration examples and implementation

| Metric | Control or reference | Primary treatment | Difference |
|---|---:|---:|---:|
| QUICK_SYSTEM inspection leaf recall (4 examples) | rule-tier 75.86% (22 / 29) | 75.86% (22 / 29) | 0 |
| QUICK_SYSTEM inspection leaf precision (4 examples) | rule-tier 59.46% (22 / 37) | 59.46% (22 / 37) | 0 |
| Pure no-fallback leaf recall / precision on QUICK examples | n/a | 31.03% / 75.00% | descriptive |
| Suggestion duplicate / malformed rate | 0% / 0% | 0% / 0% | 0 |
| Deep forbidden-target rate | 0% | 0% | 0 |
| Deterministic repeat on same draft | n/a | true | pass |
| Model artifact serialization round-trip | n/a | true | pass |

### Guardrail Metrics

| Metric | Control | Treatment | Threshold | Status |
|---|---:|---:|---|---|
| Original gate checks (6) | product baseline | primary passes 6 / 6 | Match or beat product baseline | Pass |
| Stricter rule-tier checks (6) | rule-tier reference | primary passes 6 / 6 | Match or beat deterministic reference | Pass, only via fallback |
| Stress relative degradation | clean row | max 8.70% (`threshold_noise`) | At most 20% per mode | Pass |
| Trigger stale deliveries | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word negation edit | fresh | stale, no run scheduled | Recorded risk | Open risk, unchanged |
| Fallback usage on cascade / study / QUICK | n/a | 15 / 15, 8 / 8, 4 / 4 | Recorded | All low-confidence |
| Non-fallback evaluation share | n/a | 0.00% | Adoption guard >= 20% | Fail |
| Held-out leaf micro F1 | pure 75.41%, hybrid 79.53% | n/a | Adoption guard >= 80% | Fail |
| Model parameters / weight bytes | n/a | 18,865 / 75,460 B | Bounded model | Recorded |
| Model artifact bytes | n/a | 113,682 B | Bounded artifact | Recorded |
| Primary retained vectors after dispose | 0 | 0 | Zero after dispose | Pass |
| Primary retained parameters after dispose | 0 | 0 | Zero after dispose | Pass |
| Fresh bootstrap latency | n/a | under 1 ms reported (async validation) | Instant guard | Recorded |
| Warm 8-draft latency | n/a | 238 ms (including first cold draft) | Recorded | Recorded |
| Direct dependencies | none in production | 1 prototype direct dependency | Recorded complexity | Risk |
| Dependency tree bytes | 0 in production | 508,386,783 B | Recorded complexity | Risk |
| Model cache bytes | 0 in production | 23,685,047 B | Recorded complexity | Risk |
| Corpus bytes / prototype directory bytes | n/a | 2,768,649 B / 3,079,201 B | Recorded complexity | Recorded |

Stress modes:

| Error mode | Rows | Mean suggestion precision@3 | Mean suggestion recall@3 | Mean score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 95.83% | 39.21% | 100.00% | 0.00% | Pass |
| part_drop | 24 | 95.83% | 39.21% | 91.67% | 8.33% | Pass |
| threshold_noise | 24 | 87.50% | 37.43% | 100.00% | 8.70% | Pass |
| false_present | 24 | 91.67% | 36.09% | 91.67% | 8.33% | Pass |

Deployment guard:

| Check | Observed | Requirement | Status |
|---|---:|---|---|
| Non-fallback cascade cases | 0 / 15 | meaningful share | Fail |
| Non-fallback study drafts | 0 / 8 | meaningful share | Fail |
| Combined non-fallback share | 0.00% | At least 20% | Fail |
| Non-fallback predictions within tolerance | vacuous true (0 predictions) | True | Not informative |
| Pure held-out leaf micro F1 | 75.41% | At least 80% | Fail |
| Hybrid held-out leaf micro F1 | 79.53% | At least 80% | Fail |
| Production ready after gate | false | Gate plus adoption guard | Blocked |

### Trigger simulation details

- `one-word-negation-below-delta`: becomes stale after a 2-word meaning edit and schedules no run; risk remains open.
- `fixed-delay-run`: no run before 800 ms; one run at delay; fresh after finish.
- `edit-during-flight`: stale result discarded, second run scheduled, zero stale delivery.
- `revert-cancels-pending`: pending run cancelled and freshness restored.
- `rapid-edits-coalesce`: three rapid edits coalesce into one run.
- `dispose-clears-lifecycle`: delivered state, current text and pending work cleared; later events ignored.

## Segment Analysis

### By task and draft state: quick suggestions

| Segment | Control precision / recall | Primary precision / recall | Difference |
|---|---:|---:|---:|
| Task A: shop search | 25.00% / 6.35% | 100.00% / 41.82% | +75.00 pp precision |
| Task B: account settings | 41.67% / 16.07% | 91.67% / 36.61% | +50.00 pp precision |
| vague | 66.67% / 14.29% | 100.00% / 21.43% | +33.33 pp precision |
| partial | 33.33% / 11.81% | 100.00% / 35.42% | +66.67 pp precision |
| complete | 16.67% / 6.25% | 100.00% / 37.50% | +83.33 pp precision |
| enhanced | 16.67% / 12.50% | 83.33% / 62.50% | +66.67 pp precision |

### By score top: cascade t0

| Segment | Control correct | Rule-tier / primary correct | Difference |
|---|---:|---:|---:|
| context | 15 / 15 | 15 / 15 | 0 |
| changeReq | 15 / 15 | 15 / 15 | 0 |
| successCriterions | 13 / 15 | 15 / 15 | +2 |

### By study-kit draft: primary score versus gold

| Draft | State | Primary tops (context / changeReq / successCriterions) | Primary total | Gold total | Fallback | Model confidence |
|---|---|---|---:|---:|---|---:|
| A-vague | vague | 10 / 0 / 0 | 13 | 13 | yes | 0.7975 |
| A-partial | partial | 20 / 15 / 20 | 88 | 88 | yes | 0.4317 |
| A-complete | complete | 20 / 15 / 20 | 88 | 88 | yes | 0.3357 |
| A-enhanced | enhanced | 20 / 15 / 20 | 88 | 88 | yes | 0.1832 |
| B-vague | vague | 10 / 0 / 0 | 13 | 13 | yes | 0.4849 |
| B-partial | partial | 20 / 15 / 20 | 88 | 88 | yes | 0.4849 |
| B-complete | complete | 20 / 15 / 20 | 88 | 88 | yes | 0.1524 |
| B-enhanced | enhanced | 20 / 20 / 20 | 100 | 88 | yes | 0.1712 |

### Segment Insights

Every primary evaluation map is a deterministic rule-tier fallback result, so all primary segment values equal the rule-tier reference.
The learned model's confidence is low on every evaluation draft, ranging from 0.1524 to 0.7975 on the 8 study drafts, against the calibrated 0.95 fallback threshold.
On the synthetic held-out test split the hybrid model is stronger than pure across leaf micro F1, macro F1, detail F1, top F1 and calibration, but that in-domain gain does not transfer to the frozen evaluation fixtures.
The evaluation fixtures are short product feature briefs with cross-sentence requirements; the synthetic corpus still differs enough in domain and style that the heads under-fire on real drafts.

## Visualization

Not applicable.
The experiment is small and deterministic; tables carry the result.

## Learnings

### What We Learned

1. **The larger domain-disjoint corpus helps part-level learning.** Held-out leaf micro F1 rises from 51.78% in the failed draft-map prototype to 75.41% pure and 79.53% hybrid, and zero-F1 leaves fall from 10 to 0.
   Conditional leaf F1 is 82.65% pure and 84.00% hybrid, confirming the three-state conditional mask works on the corpus.
2. **Domain and style transfer is still the blocker.** Without fallback, cascade top-pair accuracy is 37.78% pure and 46.67% hybrid, far below the 100% rule-tier reference.
   Confidence falls below the calibrated 0.95 threshold on 15 of 15 cascade cases, 8 of 8 study drafts and 4 of 4 QUICK examples.
3. **The gate pass is a fallback pass, not a learned-tier win.** Primary metrics equal the rule-tier reference exactly because every evaluation map falls back.
   The adoption guard correctly blocks production activation at 0% non-fallback share.
4. **Hybrid rule features improve in-domain part metrics, not transfer.** Adding 40 deterministic rule-leaf indicators raises held-out leaf micro F1 from 75.41% to 79.53%, detail F1 from 71.02% to 82.70% and lowers ECE from 0.0805 to 0.0486.
   It still does not clear the 20% non-fallback or 80% leaf-micro adoption bars and is kept as an ablation, not the primary.
5. **Per-leaf thresholds and L2 selection are stable and cheap.** L2 0.0005 wins on calibration for both modes with the same alphaDetail 0.30, alphaTop 0.15 and global threshold 0.65.
   Per-leaf thresholds and the 0.95 fallback threshold are stored from calibration only.
6. **Flat ablation is close but worse on leaf F1.** Removing soft gating drops pure leaf micro F1 from 75.41% to 74.80% and hybrid from 79.53% to 78.27%; top and detail heads are still diagnostic only, not part of symbolic top scoring.
7. **Lifecycle and artifact size are bounded.** The 49-head model has 18,865 parameters (75,460 bytes) and a 113,682-byte serialized artifact.
   The bounded cache held 64 part vectors before dispose and zero after; bootstrap is immediate; deterministic repeat and model round-trip both pass.
8. **Packaging cost remains large.** The prototype dependency tree is 508,386,783 bytes and the model cache is 23,685,047 bytes; Transformers.js Node exposes CPU, CoreML and WebGPU but not WASM, so the selected local CPU worker needs platform pruning.
9. **Mock consumers still do not validate specificity.** Deep questions reach 100% precision only because the generic footprint top-3 matches gold gaps; improved specificity ties at +0.20; a real consumer trace remains missing.
10. **Trigger negation risk remains separate.** Stale deliveries stay zero, but the one-word negation edit still becomes stale with no scheduled run.
11. **Weighted-score MAE errata.** Earlier harnesses triple-counted weighted score difference inside the per-top loop; corrected values are 8.53 baseline and 3.73 rule-tier on cascade, and 1.5 rule-tier on study-kit. The ordering and gate outcome are unchanged.

### Surprising Findings

- **A model that never runs still passes the frozen gate.** The deterministic fallback path makes primary output byte-for-byte equivalent to the rule-tier reference, which is strong enough to pass both original and stricter gates.
- **Conditional leaves are the easiest held-out family.** Conditional leaf F1 reaches 82.65% pure even while non-conditional leaf F1 is 70.97%, reversing the earlier prototype's conditional difficulty.
- **Affected area remains the hardest leaf in both modes.** Pure F1 is 0.4804 and hybrid is 0.5134 despite its high support, because real briefs phrase the affected area differently from the generated templates.
- **Calibration coverage does not transfer.** 24.02% of calibration rows stay above the 0.95 confidence threshold, but 0% of frozen evaluation rows do.
- **The rule-tier reference is the ceiling for the primary.** The strict comparison can only tie, not beat, because the fallback returns the exact same map.

### What We Still Don't Know

- Whether a consented, de-identified corpus of real draft parts can lift non-fallback resolution above 20% and leaf micro F1 above 80%.
- Whether the hybrid advantage on synthetic held-out parts becomes a non-fallback end-to-end advantage with more realistic data.
- Whether a smaller or alternative embedding model or a sentence-aware splitter improves real-brief confidence.
- Whether a real deep-review or rewrite consumer benefits when the map is accurate.
- Whether the production CPU worker and platform-pruned native runtime stay within extension size and latency budgets.
- How to fix the trigger one-word negation risk; it is unresolved and separate.

## Recommendation

### Decision: Do not activate the learned heads in production; keep the deterministic rule tier as the shipped path

**Rationale:**
The rebuilt learned tier makes real progress on held-out synthetic part quality: leaf micro F1 reaches 75.41% pure and 79.53% hybrid with zero zero-F1 leaves, versus 51.78% and ten zero-F1 leaves in the failed prototype.
However, it resolves 0% of frozen evaluation drafts without fallback.
The mock gate and stricter rule-tier checks pass only because every evaluation draft falls back to the deterministic rule tier.
The adoption guard fails on non-fallback share (0% versus at least 20%) and on pure held-out leaf micro F1 (75.41% versus at least 80%), and the dependency and model-cache footprint remains large.
Shipping the learned tier now would add runtime cost and risk without a measured user-facing gain.

### If Proceeding

- **Keep `core`, the extension and the hook unchanged.** Do not add `@huggingface/transformers` or the model cache to production packages yet.
- **Keep the deterministic rule tier in production** and keep `prototype/rule-tier/` as the frozen reference and fallback.
- **Build a realistic, consented corpus next.** Collect or synthesise de-identified product-brief parts across domains, audit labels independently, freeze domain-disjoint splits, and keep all evaluation fixtures out of training.
- **Reach the adoption guard before wiring.** Require at least 20% non-fallback evaluation resolution, held-out leaf micro F1 at least 80% and no regression against the rule-tier reference; report the pure and hybrid arms separately.
- **Evaluate the runtime only after quality clears.** Test a platform-pruned local ONNX CPU worker or a supported WASM path with lazy model loading, bounded in-memory vectors, zero network after model acquisition and fallback on load failure.
- **Add a discriminating real consumer trace.** Replace deterministic question and specificity mocks with a recorded or live deep-review and rewrite path that can disagree with the map before claiming downstream benefit.
- **Keep trigger negation as an open issue.** The trigger state machine still needs a semantic edit signal or another fix outside the labeller.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve `prototype/learned-tier/`, corpus, model artifact and raw results on the branch | Evaluation agent | Done |
| Record decisions in ADR 0006 and this report | Evaluation agent | 2026-12-23 |
| Keep deterministic rule tier as production path and `core` untouched | Owner | Done |
| Build a consented, independently audited realistic corpus and clear the adoption guard | Owner | Next planning cycle |
| Evaluate platform-pruned CPU/WASM worker packaging and latency | Owner | Before production wire |
| Add a real deep-review or rewrite consumer trace | Owner | Before downstream claims |
| Track the trigger one-word negation risk separately | Owner | Open |

## Appendix

### Raw Data

- `prototype/learned-tier/eval/results/results.json`
- `docs/measurements/learned-tier-2026-12-23/results.json`
- `prototype/learned-tier/model/learned-tier-model.json`
- `prototype/learned-tier/eval/fixtures/part-corpus.json`
- Corpus generator: `prototype/learned-tier/corpus/generate-corpus.mjs`
- Fixtures reused by path: `prototype/draft-map/eval/fixtures/`
- Cascade cases: `scripts/five-axis-cases.jsonl` and `scripts/grader-pathology-v3h-truth.json`
- Recorded baseline: `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`
- Rule-tier reference: `prototype/rule-tier/`
- Report decisions: `docs/adr/0006-learned-tier-runtime-data-and-fallback.md`

### Statistical Methodology

- Design: paired baseline, deterministic rule-tier reference, pure and hybrid learned arms on the same frozen fixtures.
- Intervals: Wilson or bootstrap 95 percent intervals over per-draft means for suggestion precision and recall with 2,000 resamples and deterministic seed 20261222.
- No p-values are used as decision evidence because the mock outputs are deterministic except the three fixed error-injection seeds.
- Sample size: 8 study-kit drafts; 15 cascade truth cases; 2 deep-review pairs; 2 improved-prompt pairs; 96 stress rows; 6 trigger scenarios; 4 QUICK examples; 8,450 corpus rows.
- Corpus split: 15 train domains, 5 calibration domains and 5 test domains, domain-disjoint; no evaluation fixture appears in the corpus.
- Threshold selection: L2 selected on calibration leaf macro F1; gating and per-leaf thresholds selected on calibration leaf F1; fallback confidence threshold selected on calibration exact-row accuracy and kept leaf F1 only.
- Labels were not taken from rule-tier outputs; the hybrid arm adds rule-tier leaf indicators as input features only.

### Known Issues

- The corpus is constructive synthetic text from templates and domain packs, not independently collected or human-audited real prompts.
- Labels in the corpus are orchestrator-authored constructive labels; a human audit subset was not independently collected in this delivery.
- All evaluation fixtures fall back to the deterministic rule tier, so the learned heads add no measured non-fallback value on the gate.
- The hybrid arm improves held-out synthetic part F1 but is not selected and does not clear the adoption guard.
- The deep-question and improved-prompt consumers are deterministic mocks, not live model calls.
- The prototype dependency tree is 508 MB and the model cache is 23.7 MB; production packaging is not implemented.
- The earlier weighted-score MAE calculation was triple-counted; this report uses corrected values and records the errata.
- The trigger one-word negation staleness risk remains open.

---

*Results documented on 2026-12-23. Decision recorded on 2026-12-23.*
