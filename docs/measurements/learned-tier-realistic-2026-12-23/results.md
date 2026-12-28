---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: Audited realistic corpus and shallow-head tier passing the full gate

Status note (2026-12-28): The production activation boundary in this report is historical.
ADR 0008 and ADR 0010 supersede it.
The measured results stay unchanged.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/learned-tier-realistic-2026-12-23/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-realistic-2026-12-23 |
| **Experiment Name** | Local MiniLM embeddings plus 49 calibrated shallow heads over an independently audited realistic corpus with deterministic rule-tier fallback |
| **Status** | Completed; original gate, stricter rule-tier gate, adoption guard and corpus integrity checks pass; prototype productionReady is true |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired within draft and case: product baseline and deterministic rule-tier reference versus pure, hybrid and flat learned arms |
| **Total Sample Size** | 10,072 corpus rows (6,824 train, 1,625 calibration, 1,623 test) over 31 domains; 121-row blind audit sample; 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios, 4 QUICK examples |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/learned-tier/README.md`, ADR 0006 and ADR 0007 |
| **Raw data** | `prototype/learned-tier/eval/results/results.json` (copy: `docs/measurements/learned-tier-realistic-2026-12-23/results.json`) |

The evaluation harness remains mock-only for the consumer steps.
The local MiniLM encoder runs on CPU with quantized q8 weights and 384 dimensions.
The harness makes no live generative model calls.
The independent corpus audit was a separate blind review by a fresh reviewer agent that saw only the 121-row blind sample and the label guide.
`core`, the extension and the hook remain untouched.

## Hypothesis Recap

**Original Hypothesis:**

> A local embedding plus 49 shallow-head labeller with calibrated leaf decisions and deterministic rule-tier fallback can match or beat both the current product path and the deterministic rule-tier reference on the shared evaluation gate at bounded complexity, and resolve a meaningful share of evaluation drafts without fallback.

**Success Criteria:**

- The original six gate checks match or beat the current product path.
- Stricter checks match or beat the deterministic rule-tier reference on suggestions, score accuracy, deep questions, specificity, stress and trigger freshness.
- Error injection stays within 20 percent relative degradation.
- Trigger simulation has zero stale deliveries.
- The adoption guard passes: non-fallback share at least 20 percent, every non-fallback prediction within one step of truth on all three tops, and held-out pure leaf micro F1 at least 80 percent.
- Corpus provenance, zero leakage, consent validity and independent audit checks pass.
- The learned tier stays local, keeps vectors in memory only and clears model and vectors on dispose.

## Corpus and Audit

### Corpus construction

| Item | Value |
|---|---:|
| Total rows | 10,072 |
| Train rows / domains | 6,824 / 21 |
| Calibration rows / domains | 1,625 / 5 |
| Test rows / domains | 1,623 / 5 |
| Source domains | 31 |
| Realistic frames | 628 |
| Leaf-focused frames | 3,720 rows |
| Directive frames | 3,904 rows |
| Scenario-draft parts | 2,076 rows |
| Vague negatives | 372 rows |
| Minimum leaf support train / calibration / test | 63 / 15 / 15 |
| Duplicate ids / duplicate texts / domain overlap | 0 / 0 / none |
| Row origin | `leaf-realistic`, `directive`, `scenario-part`, `vague-negative` |
| Draft units (singleton / multi-part) | 7,996 / 403 |
| Multi-part draft sizes (4 / 5 / 6 parts) | 32 / 278 / 93 |

The corpus covers 31 domains: 15 original general-app domains plus 6 review, prompt, Q&A, rule, task-catalog and settings domains in train, 5 calibration domains and 5 test domains.
The regression split remains domain-disjoint: 21 train domains, 5 calibration domains and 5 test domains.
The test split uses `account`, `annotations`, `benchmark`, `catalog` and `shop`.
The train split uses `analytics`, `billing`, `bookings`, `calendar`, `chat`, `docs`, `fitness`, `inventory`, `library`, `maps`, `media`, `notes`, `promptbench`, `qahub`, `recipes`, `reviewdesk`, `rulekit`, `settingsflow`, `taskdesk`, `tasks` and `travel`.
The calibration split uses `discussions`, `email`, `files`, `forms` and `support`.

The corpus is repository-authored synthetic text, not real user prompt data.
No real user prompt, study log, recorded answer, workspace file or QUICK_SYSTEM example was collected or used.
Every row carries a synthetic-owned consent record with the version `consent-v1` and states `personalData: false` and the MIT license.
The reusable consent module validates real per-subject consent records for future ingestion and rejects missing consent, non-hashed subject ids, missing `model-training` permission, non-deidentified rows and non-revocable consent.
The de-identification helper redacts email, phone and IPv4 values, and the secret screen rejects secret-like text.
The corpus check verifies row consent, absence of secrets, duplicate ids and texts, domain disjointness, canonical labels and minimum leaf support.
The full consent and row-provenance record lives in `part-corpus.json` metadata and per-row provenance.

### Leakage guard

The generator now filters every candidate row against frozen evaluation drafts, cascade cases, QUICK examples, enhanced prompts and deep questions before freezing the corpus.
The guard treats punctuation-normalized exact matches and Jaccard token similarity at or above 0.7 as leakage.
Three near matches were removed during generation: `Fix the product search in Bean & Leaf Shop.`, `Add a task catalog for viewers to the catalog drop-down.` and `Add a queue-depth panel to the catalog drop-down.`.
The frozen manifest reports zero exact matches and zero near matches over 0.7.
The training harness now requires both exact and near counts to be zero for `leakageCheck.passed`.

### Independent blind audit

The audit sample is a deterministic stratified sample of 121 rows: 61 train, 30 calibration and 30 test rows.
It covers all 40 canonical leaves and all four row origins.
The blind sample contains only row ids, split labels and text.
The independent reviewer received only `corpus/audit/blind-sample.json` and `corpus/audit/label-guide.md`, and did not read templates, generator code, corpus labels or provenance.
A first pilot round with an earlier guide had 48 of 121 exact set matches, 75.81 percent micro F1 and 73 disagreements.
Most pilot disagreements came from three guide ambiguities: product names counted as Affected area, directive surfaces missing Affected area, and test commands collecting Capability, Affected area or Work order.
The label guide was clarified with explicit conventions, and a fresh independent reviewer re-labelled the same blind sample without seeing the pilot labels.
The final audit report records the second blind review.

| Audit metric | Value |
|---|---:|
| Reviewed rows | 121 |
| Exact label-set matches | 113 / 121 |
| Exact set rate | 93.39% |
| Micro precision / recall / F1 | 95.67% / 99.00% / 97.31% |
| Macro F1 across supported leaves | 98.25% |
| Supported leaves | 40 |
| Disagreements | 8 |
| Train / calibration / test exact rate | 93.44% / 90.00% / 96.67% |
| Train / calibration / test micro F1 | 98.21% / 96.77% / 95.65% |

The eight remaining disagreements are boundary choices: five conditional or failure sentences counted Capability by the reviewer, one failure sentence counted Failure where the corpus has Conditional behaviour and Contextual invariant, one work-order sentence counted Capability, and one field-error sentence differed on Conditional/Failure versus Capability/Outcome.
The final audit report is `prototype/learned-tier/corpus/audit/audit-report.json`, with a copy at `docs/measurements/learned-tier-realistic-2026-12-23/audit-report.json`.
Pilot artifacts are kept as `independent-labels-r1.json` and `audit-report-r1.json`.
This is an independent blind review by a separate reviewer agent, not a human domain-expert audit.
Real user prompts still require explicit consent, local de-identification, secret removal and a human audit before use.

## Training and Calibration

| Item | Pure primary | Hybrid ablation |
|---|---:|---:|
| Feature mode | embedding | embedding plus 40 rule-leaf indicators |
| Selected L2 | 0.0001 | 0.0001 |
| Epochs / batch / learning rate | 40 / 64 / 0.03 | 40 / 64 / 0.03 |
| Positive weighting | balanced | balanced |
| Selected alphaDetail / alphaTop | 0.30 / 0.15 | 0.30 / 0.15 |
| Selected global leaf threshold | 0.65 | 0.65 |
| Per-leaf thresholds | F-beta 2 per leaf on calibration | F-beta 2 per leaf on calibration |
| Detail / top threshold | 0.65 / 0.55 | 0.55 / 0.60 |
| Fallback confidence mode | min-fired, empty prediction always falls back | min-fired, empty prediction always falls back |
| Calibrated fallback threshold | 0.65 | 0.70 |
| Model heads / parameters | 49 / 18,865 | 49 / 18,865 |
| Model hash prefix | `453e2e83d4ea878c` | `3e35ba54a705b844` |
| Model artifact bytes | 113,711 | n/a (only primary is serialized) |

The L2 grid was extended to `[0.0001, 0.0002, 0.0005]` and was selected on calibration macro leaf F1.
Calibration macro F1 was 0.8519, 0.8442 and 0.8344 for L2 0.0001, 0.0002 and 0.0005.
Per-leaf thresholds use F-beta 2 on calibration to favor recall; the fallback guards unreliable predictions.
The fallback threshold is calibrated on calibration draft units, not single parts.
The calibration unit builder keeps the 65 scenario drafts and builds a realistic mix of 200 singleton units and 285 multi-part units from the non-scenario rows.
A unit is correct for fallback only when all three derived tops are within five points of its gold tops.
Four confidence modes were evaluated on calibration: min-fired, log-likelihood, mean-margin and mean-certainty.
The min-fired mode was selected on calibration with 49.28 percent coverage, 85.77 percent top-tolerance accuracy, 59.83 percent exact leaf-set accuracy and 92.04 percent kept leaf micro F1 at threshold 0.65.
An empty prediction always falls back to the deterministic rule tier.
The embedding adapter was also corrected to encode one text per model call.
Batched MiniLM inference pads shorter rows and changed their vectors in the quantized runtime; single-text calls keep training, calibration and inference vectors identical.
This consistency fix changed the previous prototype numbers and is now part of the measured pipeline.

## Results

### Primary metrics against baseline and rule-tier reference

| Metric | Product baseline | Rule-tier reference | Primary learned plus fallback |
|---|---:|---:|---:|
| Quick suggestions precision@3 | 33.33% | 95.83% | 95.83% |
| Quick suggestions recall@3 | 11.21% | 39.21% | 39.21% |
| Quick suggestions hits / slots | 8 / 24 | 23 / 24 | 23 / 24 |
| Quick score top-pair accuracy | 95.56% | 100.00% | 100.00% |
| Quick score weighted MAE | 8.53 corrected | 3.73 | 3.73 |
| Quick score mean absolute step error | 0.467 | 0.200 | 0.200 |
| Deep questions precision@3 | 66.67% | 100.00% | 100.00% |
| Deep questions recall@3 | 23.61% | 35.42% | 35.42% |
| Deep questions hits / slots | 4 / 6 | 6 / 6 | 6 / 6 |
| Improved prompt specificity delta | +0.20 | +0.20 | +0.20 |
| Stress maximum relative drop | n/a | 8.70% | 8.70% |
| Trigger stale deliveries | n/a | 0 | 0 |

Primary suggestion precision 95.83% has a bootstrap 95% interval of 87.50 to 100.00 percent, and recall 39.21% has an interval of 28.94 to 51.12 percent.
Primary score per-top accuracy is 15 of 15 for context, changeReq and successCriterions.
Primary mean signed deltas are +1.67 context, -0.67 changeReq and +0.67 successCriterions.
The primary equals the rule-tier reference on every gate metric.
The non-fallback maps are exact on their tops: `catalog-vague`, `answers-vague`, `gaps-vague`, `fewshot-vague` and study draft `B-vague` all produce the truth tops.
The other 18 evaluation drafts fall back on low confidence.
Every multi-part evaluation draft still falls back; the five non-fallback units are single-sentence vague drafts.

### Adoption guard and corpus integrity

| Check | Observed | Requirement | Status |
|---|---:|---|---|
| Non-fallback cascade cases | 4 / 15 | meaningful share | Pass |
| Non-fallback study drafts | 1 / 8 | meaningful share | Pass |
| Combined non-fallback share | 21.74% (5 / 23) | At least 20% | Pass |
| Non-fallback predictions within one step on all tops | true | True | Pass |
| Pure held-out leaf micro F1 | 83.43% | At least 80% | Pass |
| Zero-leakage guard | true | Zero exact and near matches | Pass |
| Domain-disjoint manifest | true | Disjoint domains | Pass |
| Consent validity on all rows | true | All rows valid | Pass |
| Independent audit present | 121 rows | At least 100 rows | Pass |
| Independent audit exact set rate | 93.39% | At least 85% | Pass |
| Independent audit micro F1 | 97.31% | At least 90% | Pass |
| Original gate | 6 / 6 | Match or beat product baseline | Pass |
| Stricter rule-tier gate | 6 / 6 | Match or beat rule-tier reference | Pass |
| Prototype productionReady | true | All checks pass | Pass |

The non-fallback share clears the 20 percent bar narrowly at 21.74 percent.
The result is real for the pre-registered guard, but it does not show learned-head reliability on realistic multi-sentence drafts.
The deterministic rule tier remains the fallback for every multi-part evaluation draft and for 18 of 23 evaluation units.
Production integration is therefore unblocked by the prototype gate, while the rule tier stays the safe production path until Phase 5 packaging and rollout checks complete.

### Part-level metrics

Held-out test split: 1,623 domain-disjoint rows.

| Metric | Pure hierarchical | Hybrid hierarchical | Pure flat heads | Hybrid flat heads |
|---|---:|---:|---:|---:|
| Leaf micro precision | 77.67% | 80.14% | 74.46% | 78.20% |
| Leaf micro recall | 90.11% | 94.68% | 90.90% | 93.64% |
| Leaf micro F1 | 83.43% | 86.81% | 81.87% | 85.23% |
| Leaf macro F1 | 83.72% | 85.99% | 78.91% | 82.62% |
| Conditional leaf F1 | 81.73% | 80.46% | n/a | n/a |
| Non-conditional leaf F1 | 83.93% | 88.80% | n/a | n/a |
| Detail micro F1 | 78.65% | 89.97% | 78.65% | 89.97% |
| Top micro F1 | 82.96% | 89.69% | 82.96% | 89.69% |
| Leaf calibration Brier | 0.0198 | 0.0141 | n/a | n/a |
| Leaf calibration ECE | 0.0251 | 0.0165 | n/a | n/a |
| Parent support rate for fired leaves | 74.52% | 85.18% | n/a | n/a |
| Zero-F1 leaves | 0 | 0 | 0 | 0 |

The hybrid improves held-out part metrics, but its end-to-end fallback arm is worse on quick score accuracy: 93.33 percent top-pair accuracy and 7.93 weighted MAE against the pure primary 100 percent and 3.73.
The pure embedding primary remains selected.
Hardest pure leaves by held-out F1 are `Work order` 0.5686, `Enumerated places` 0.6857, `Monitoring or observability obligation` 0.7339, `Security, privacy or safety obligation` 0.7353, `Precedence or tie-break rule` 0.7379 and `Priority among asks` 0.7547.

### Stress modes

| Error mode | Rows | Mean suggestion precision@3 | Mean suggestion recall@3 | Mean score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 95.83% | 39.21% | 100.00% | 0.00% | Pass |
| part_drop | 24 | 95.83% | 39.21% | 91.67% | 8.33% | Pass |
| threshold_noise | 24 | 87.50% | 37.43% | 100.00% | 8.70% | Pass |
| false_present | 24 | 91.67% | 36.09% | 91.67% | 8.33% | Pass |

### Trigger, lifecycle and complexity

| Item | Value |
|---|---:|
| Trigger scenarios | 6 |
| Stale deliveries observed | 0 |
| One-word negation edit becomes stale with no scheduled run | true (open risk, unchanged) |
| Retained part vectors before dispose | 64 (bounded cache cap) |
| Retained part vectors after dispose | 0 |
| Retained model parameters after dispose | 0 |
| Fresh bootstrap latency | 1 ms |
| Warm 8-draft latency | 98 ms |
| Deterministic repeat | true |
| Model artifact round-trip | true |
| Model parameters / weight bytes | 18,865 / 75,460 B |
| Model artifact bytes | 113,711 B |
| Corpus fixture bytes | 9,187,046 B |
| Prototype directory bytes | 10,821,418 B |
| Dependency tree bytes | 508,386,783 B |
| Model cache bytes | 23,685,047 B |
| Direct dependencies | 1 (`@huggingface/transformers`) |

### Other descriptive metrics

| Metric | Primary | Rule-tier reference |
|---|---:|---:|
| QUICK_SYSTEM inspection leaf recall (4 examples) | 68.97% (20 / 29) | 75.86% (22 / 29) |
| QUICK_SYSTEM inspection leaf precision (4 examples) | 64.52% (20 / 31) | 59.46% (22 / 37) |
| Suggestion duplicate / malformed rate | 0% / 0% | 0% / 0% |
| Deep forbidden-target rate | 0% | 0% |
| Study-kit score top-pair accuracy / weighted MAE | 100% / 1.5 | 100% / 1.5 |
| Fallback usage on cascade / study / QUICK | 11 / 15, 7 / 8, 3 / 4 | n/a |

The QUICK example inspection is descriptive only and is not part of the gate.
Primary falls back on three of the four QUICK examples, and the one non-fallback map lowers the inspection leaf recall compared with the rule tier.

## Segment Analysis

### By task and draft state: quick suggestions

| Segment | Baseline precision / recall | Primary precision / recall | Difference |
|---|---:|---:|---:|
| Task A: shop search | 25.00% / 6.35% | 100.00% / 41.82% | +75.00 pp precision |
| Task B: account settings | 41.67% / 16.07% | 91.67% / 36.61% | +50.00 pp precision |
| vague | 66.67% / 14.29% | 100.00% / 21.43% | +33.33 pp precision |
| partial | 33.33% / 11.81% | 100.00% / 35.42% | +66.67 pp precision |
| complete | 16.67% / 6.25% | 100.00% / 37.50% | +83.33 pp precision |
| enhanced | 16.67% / 12.50% | 83.33% / 62.50% | +66.67 pp precision |

### By study-kit draft: primary score versus gold

| Draft | State | Primary tops (context / changeReq / successCriterions) | Primary total | Gold total | Fallback | Model confidence |
|---|---|---|---:|---:|---|---:|
| A-vague | vague | 10 / 0 / 0 | 13 | 13 | yes | 0.5539 |
| A-partial | partial | 20 / 15 / 20 | 88 | 88 | yes | 0.5539 |
| A-complete | complete | 20 / 15 / 20 | 88 | 88 | yes | 0.4401 |
| A-enhanced | enhanced | 20 / 15 / 20 | 88 | 88 | yes | 0.0000 |
| B-vague | vague | 10 / 0 / 0 | 13 | 13 | no | 0.9563 |
| B-partial | partial | 20 / 15 / 20 | 88 | 88 | yes | 0.3931 |
| B-complete | complete | 20 / 15 / 20 | 88 | 88 | yes | 0.0000 |
| B-enhanced | enhanced | 20 / 20 / 20 | 100 | 88 | yes | 0.0000 |

### Segment insights

All primary evaluation maps match the rule-tier reference in gate metrics because 18 of 23 units fall back.
The five non-fallback units are single-sentence vague drafts that the heads resolve confidently and correctly.
Every multi-part evaluation draft falls back, because a draft takes the minimum confidence across its parts and an empty part prediction always triggers fallback.
The held-out split has 0 zero-F1 leaves and 83.43 percent pure leaf micro F1, up from 75.41 percent in the previous synthetic corpus.
The hybrid raises held-out part quality to 86.81 percent micro F1, but produces worse end-to-end score accuracy when it resolves evaluation fixtures without fallback.

## Learnings

### What We Learned

1. **Realistic sentence shape and domain coverage matter more than raw row count.** The prior corpus had 8,450 rows but stilted templates; the new 10,072-row corpus adds natural feature-brief directives, long list behavior, and review, prompt, Q&A and task-catalog domains.
2. **The independent audit found guide ambiguity first, then high agreement.** Pilot exact agreement was 39.67 percent; after explicit label conventions and a fresh blind review, exact set agreement rose to 93.39 percent and micro F1 to 97.31 percent across all 40 leaves.
3. **Leakage detection must treat near matches as failures.** Punctuation-stripped phrases like `Make the rule suggestions better.` were counted as near matches at Jaccard 1.0, not exact matches. The guard now fails on both exact and near matches and the corpus has zero overlap.
4. **Embedding batching changed vectors.** Batched MiniLM calls padded short rows and shifted their normalized vectors in the quantized runtime. Encoding one text per call keeps training, calibration and inference consistent.
5. **Draft-level confidence calibration is closer to the evaluation unit.** Calibrating on a realistic mix of 200 singleton and 285 multi-part draft units selected min-fired confidence with a 0.65 threshold and an empty prediction always falling back.
6. **The adoption guard passes narrowly at 21.74 percent.** All five non-fallback units are single-sentence vague drafts. The share clears the pre-registered 20 percent bar, but multi-part drafts still rely on the deterministic rule tier.
7. **The stricter rule-tier gate passes too.** Primary suggestions, deep questions, specificity, stress and trigger metrics match the rule-tier reference, and the score MAE is the corrected 3.73 equal to the reference.
8. **Recall-leaning per-leaf thresholds lift evaluation resolution without breaking held-out F1.** F-beta 2 per-leaf calibration on calibration data keeps pure held-out leaf micro F1 at 83.43 percent while lifting short vague drafts above the fallback threshold.
9. **Hybrid rule features improve part-level F1 but not end-to-end score accuracy.** The hybrid reaches 86.81 percent held-out leaf micro F1, yet its fallback arm has 93.33 percent top-pair accuracy and 7.93 weighted MAE, so pure remains the primary arm.
10. **Packaging and consumer gaps remain.** The dependency tree is 508 MB, the model cache is 23.7 MB, the deep and rewrite consumers remain deterministic mocks, and the trigger one-word negation staleness risk is still open.
11. **The earlier weighted-score MAE errata still holds.** Corrected baseline MAE is 8.53 and rule-tier MAE is 3.73; earlier reports triple-counted the value.

### Surprising Findings

- **The audited realistic corpus moves held-out leaf micro F1 above 80 percent in pure mode.** The corpus alone took pure held-out leaf micro F1 from 75.41 to 83.43 percent before threshold changes.
- **A narrow guard pass still counts.** The learned heads resolve exactly the five single-part vague evaluation drafts that the guard needs, and all five predictions are exact on tops.
- **The deterministic rule tier is still the multi-part safety net.** Every multi-sentence study draft and cascade case falls back after the new corpus.
- **The independent audit changed the corpus guide more than the corpus labels.** The final corpus matched the independent reviewer on 113 of 121 rows after the guide removed ambiguity.

### What We Still Don't Know

- Whether a truly consented, human-audited real prompt corpus clears the guard with a wider margin and resolves multi-sentence drafts.
- Whether the hybrid part-quality gain can be turned into better end-to-end score accuracy with a stronger confidence model.
- Whether a real deep-review or rewrite consumer benefits when the map is accurate.
- Whether a platform-pruned CPU worker or another supported runtime fits the extension size and latency budget.
- How to fix the trigger one-word negation risk; it remains separate and unchanged.

## Recommendation

### Decision: Adoption guard cleared; keep production integration behind Phase 5 packaging and rollout checks

**Rationale:**
The rebuilt corpus is consented in provenance terms as repository-authored synthetic data with no personal data, passes zero-leakage and disjoint-split checks, and has an independent blind audit with 93.39 percent exact set agreement and 97.31 percent micro F1.
The primary learned tier plus deterministic fallback passes the original six checks, the stricter six rule-tier checks, the adoption guard and the new corpus integrity checks.
The gate reports `productionReady: true` for the prototype.

The margin is narrow: non-fallback share is 21.74 percent and every resolved unit is a single-sentence vague draft.
All multi-part drafts still fall back to the deterministic rule tier.
The corpus is synthetic and independently audited by an agent, not collected from consented users and audited by human experts.
The deep-review and rewrite consumers remain deterministic mocks, and the runtime footprint is still large.
This delivery therefore clears the adoption guard without wiring the learned heads into `core`, the extension or the hook.

### If Proceeding

- **Keep the deterministic rule tier as the production path and fallback.** Do not remove or degrade the rule-tier reference while packaging the learned tier.
- **Proceed to Phase 5 hardening next.** Package a platform-pruned CPU worker, pin the model cache, add a feature flag and verify lazy loading, bounded vector cache and dispose behavior in the real extension host.
- **Add a real deep-review or rewrite consumer trace.** Replace deterministic consumers in the claim path with a recorded or live consumer that can disagree with the map.
- **Expand to a consented real corpus when available.** Require explicit consent, local de-identification, secret removal, domain-disjoint splits, human audit and frozen evaluation fixtures.
- **Review the eight audit disagreements.** Decide whether the boundary conventions for failure versus conditional behavior should change before the next corpus version.
- **Keep trigger negation separate.** The one-word negation edit still becomes stale without scheduling a run.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve the realistic corpus, audit artifacts, model artifact and raw results | Evaluation agent | Done |
| Record decisions in ADR 0007 and this report | Evaluation agent | 2026-12-23 |
| Keep `core`, the extension and the hook untouched in this delivery | Owner | Done |
| Start Phase 5 runtime packaging, feature flag and host lifecycle checks | Owner | Next cycle |
| Add a real deep-review or rewrite consumer trace | Owner | Before downstream claims |
| Build a consented human-audited real prompt corpus | Owner | Before general rollout |
| Track the trigger one-word negation risk separately | Owner | Open |

## Appendix

### Raw Data

- `prototype/learned-tier/eval/results/results.json`
- `docs/measurements/learned-tier-realistic-2026-12-23/results.json`
- `docs/measurements/learned-tier-realistic-2026-12-23/audit-report.json`
- `prototype/learned-tier/eval/fixtures/part-corpus.json`
- `prototype/learned-tier/model/learned-tier-model.json`
- `prototype/learned-tier/corpus/audit/audit-report.json`
- `prototype/learned-tier/corpus/audit/blind-sample.json`
- `prototype/learned-tier/corpus/audit/independent-labels.json`
- `prototype/learned-tier/corpus/audit/label-guide.md`
- Corpus generator: `prototype/learned-tier/corpus/generate-corpus.mjs`
- Leakage guard: `prototype/learned-tier/corpus/leakage-guard.mjs`
- Consent helpers: `prototype/learned-tier/corpus/consent.mjs`
- Audit tooling: `prototype/learned-tier/corpus/audit-sample.mjs` and `audit-report.mjs`

### Statistical Methodology

- Design: paired baseline, deterministic rule-tier reference, pure and hybrid learned arms on the same frozen fixtures.
- Intervals: bootstrap 95 percent intervals over per-draft means for suggestion precision and recall with 2,000 resamples and deterministic seed 20261222.
- No p-values are used as decision evidence because the mock outputs are deterministic except the three fixed error-injection seeds.
- Sample size: 8 study-kit drafts; 15 cascade truth cases; 2 deep-review pairs; 2 improved-prompt pairs; 96 stress rows; 6 trigger scenarios; 4 QUICK examples; 10,072 corpus rows; 121 audited rows.
- Corpus split: 21 train domains, 5 calibration domains and 5 test domains, domain-disjoint; no evaluation fixture appears in the corpus at exact or 0.7 Jaccard near match.
- Threshold selection: L2 selected on calibration leaf macro F1; gating grid on calibration leaf F1; per-leaf thresholds with F-beta 2 on calibration leaf decisions; fallback mode and threshold on 485 calibration draft units with coverage at least 0.25, top-tolerance accuracy at least 0.85 and kept leaf micro F1 at least 0.85.
- Labels were not taken from rule-tier outputs; the hybrid arm adds rule-tier leaf indicators as input features only.

### Known Issues

- The corpus is repository-authored synthetic text, not real user prompts.
- The independent audit is a separate blind reviewer agent, not a human domain-expert audit.
- The non-fallback share is 21.74 percent and all resolved units are single-sentence vague drafts.
- Every multi-sentence evaluation draft still falls back to the deterministic rule tier.
- The deep-question and improved-prompt consumers are deterministic mocks, not live model calls.
- The prototype dependency tree is 508 MB and the model cache is 23.7 MB; production packaging is not implemented.
- The one-word negation trigger staleness risk remains open.
- Eight audit disagreements remain boundary-convention questions.

---

*Results documented on 2026-12-23. Decision recorded in ADR 0007 on 2026-12-23.*

Follow-up: the fallback-boundary stress report in `docs/measurements/learned-tier-boundary-stress-2026-12-23/results.md` and ADR 0008 show zero incremental quality benefit on frozen evaluation fixtures and reject production activation.
The mechanical gate values above remain historical evidence for the audited corpus.
