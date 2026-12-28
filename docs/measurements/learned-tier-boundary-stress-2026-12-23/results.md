---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: Fallback-boundary stress test of the learned shallow-head tier

Status note (2026-12-28): The activation rejection in this report is historical.
ADR 0010 supersedes the activation rejection for development promotion.
The measured results stay unchanged.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/learned-tier-boundary-stress-2026-12-23/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-boundary-stress-2026-12-23 |
| **Experiment Name** | Fallback-boundary stress test: does the logistic regression deliver quality benefits over the deterministic rule tier? |
| **Status** | Completed; no incremental quality benefit on frozen evaluation fixtures; benefit guard fails; production activation rejected |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired per unit: deterministic rule tier versus learned-only, calibrated learned plus fallback, and an oracle selector on the same units |
| **Total Sample Size** | 23 frozen evaluation units (15 cascade cases, 8 study drafts), 1,623 held-out corpus test rows and 65 held-out multi-part scenario drafts; 2,000 bootstrap resamples per interval |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/learned-tier/eval/stress-boundary.mjs` and ADR 0008 |
| **Raw data** | `prototype/learned-tier/eval/results/boundary-stress.json` (copy: `docs/measurements/learned-tier-boundary-stress-2026-12-23/boundary-stress.json`) |

This analysis is read-only over the frozen corpus, model artifact and evaluation fixtures.
It trains no model and makes no live generative model calls.
The question is narrow: does the 49-head logistic regression deliver measurable quality benefit beyond the deterministic rule tier once the calibrated fallback boundary is stressed?

**Answer:** On the frozen evaluation fixtures, no.
The calibrated learned-plus-fallback system produces the same leaf sets as the deterministic rule tier on all 23 units, and the learned-only model never beats the rule tier on any unit.
The fallback boundary contributes 0 wins over the rule tier at every threshold from 0 to 0.99.
On the held-out synthetic corpus test split, the learned heads beat the rule tier by a large margin, but that gain is in-distribution and the fallback lowers it.
Production activation is therefore rejected in ADR 0008 even though the mechanical gate passed in ADR 0007.

## Decision Rule

A mechanical gate pass through fallback is not a quality benefit.
The stress analysis adds a learned-benefit guard:

- the calibrated system must improve at least one evaluation unit over the deterministic rule tier;
- no evaluation unit may worsen;
- at least one non-fallback unit must produce a leaf set distinct from the rule tier.

That guard fails here: 0 improved units, 0 worsened units, 23 tied units, 23 of 23 leaf sets identical to the rule tier, and 0 distinct non-fallback leaf sets.

## Experiment 1: Frozen evaluation fixtures

Arms: `rule` is the deterministic rule tier; `learned-only` disables fallback (threshold 0); `calibrated fallback` is the serialized policy at threshold 0.65 with min-fired confidence; `oracle` picks whichever of rule or learned has lower weighted score error per unit with ties preferring the rule tier.

| Metric | Rule tier | Learned only | Calibrated fallback | Oracle |
|---|---:|---:|---:|---:|
| Cascade top-pair accuracy | 100.00% | 71.11% | 100.00% | 100.00% |
| Cascade all-tops within one step | 100.00% | 53.33% | 100.00% | 100.00% |
| Cascade weighted-score MAE | 3.73 | 25.53 | 3.73 | 3.73 |
| Study all-tops within one step | 100.00% | 75.00% | 100.00% | 100.00% |
| Study weighted-score MAE | 1.50 | 14.13 | 1.50 | 1.50 |
| Combined all-tops within one step | 100.00% | 60.87% | 100.00% | 100.00% |
| Combined exact tops | 60.87% | 34.78% | 60.87% | 60.87% |
| Combined weighted-score MAE | 2.96 | 21.57 | 2.96 | 2.96 |
| Study leaf micro F1 | 85.86% | 79.19% | 85.86% | 85.86% |
| Study leaf macro F1 | 81.97% | 65.55% | 81.97% | 81.97% |
| Study suggestions precision@3 | 95.83% | 95.83% | 95.83% | 95.83% |
| Study suggestions recall@3 | 39.21% | 39.21% | 39.21% | 39.21% |
| Study deep precision@3 | 100.00% | 100.00% | 100.00% | 100.00% |
| Study deep recall@3 | 35.42% | 35.42% | 35.42% | 35.42% |
| Specificity delta | +0.20 | +0.20 | +0.20 | +0.20 |
| Win / tie / loss versus rule by weighted error | n/a | 0 / 11 / 12 | 0 / 23 / 0 | 0 / 23 / 0 |

The learned-only model has 0 wins, 11 ties and 12 losses against the rule tier by weighted error.
It has 0 top-tolerance wins, 14 top-tolerance ties and 9 top-tolerance losses.
The calibrated system has 0 wins and 23 ties.
The oracle selector selects the rule map on all 23 units, so the maximum possible incremental quality benefit on the frozen fixtures is exactly zero.

### Non-fallback units at the calibrated boundary

Five units clear the 0.65 confidence threshold.
All five have the same leaf set as the rule tier, the same tops and zero weighted error.

| Unit | Confidence | Rule error | Learned error | Same leaf set as rule |
|---|---:|---:|---:|---|
| `case:catalog-vague` | 0.9979 | 0 | 0 | yes |
| `case:answers-vague` | 0.9909 | 0 | 0 | yes |
| `study:B-vague` | 0.9563 | 0 | 0 | yes |
| `case:gaps-vague` | 0.7307 | 0 | 0 | yes |
| `case:fewshot-vague` | 0.6637 | 0 | 0 | yes |

The next unit below the boundary is `case:edit-vague` at confidence 0.6308.
Its rule error is 0 and its learned error is 25, so lowering the threshold below 0.63 adds a loss, not a win.
The calibrated map matches the rule tier leaf set on 23 of 23 units; the learned-only map matches on 7 of 23 units and differs on 16.

### Paired bootstrap on evaluation units

| Comparison | Metric | Observed difference | 95% bootstrap interval |
|---|---|---:|---|
| Calibrated versus rule | Combined weighted MAE | 0 | [0, 0] |
| Calibrated versus rule | All-tops within rate | 0 | [0, 0] |
| Calibrated versus rule | Cascade subset weighted MAE | 0 | [0, 0] |
| Calibrated versus rule | Study subset weighted MAE | 0 | [0, 0] |
| Learned only versus rule | Combined weighted MAE | +18.61 | [+9.83, +29.22] |
| Learned only versus rule | All-tops within rate | -39.13 pp | [-60.87, -21.74] pp |
| Oracle versus rule | Combined weighted MAE | 0 | [0, 0] |
| Oracle versus rule | All-tops within rate | 0 | [0, 0] |

Positive MAE differences are worse than the rule tier; negative all-tops differences are worse than the rule tier.

### Threshold sweep on frozen evaluation fixtures

| Threshold | Non-fallback units | All-tops within | Weighted MAE | Cascade MAE | Study MAE | Used-unit W / T / L | MAE delta versus rule |
|---:|---:|---:|---:|---:|---:|---|---:|
| 0 | 23 | 60.87% | 21.57 | 25.53 | 14.13 | 0 / 11 / 12 | +18.61 |
| 0.10 | 14 | 82.61% | 9.22 | 9.13 | 9.38 | 0 / 9 / 5 | +6.26 |
| 0.30 | 14 | 82.61% | 9.22 | 9.13 | 9.38 | 0 / 9 / 5 | +6.26 |
| 0.40 | 13 | 82.61% | 8.70 | 9.13 | 7.88 | 0 / 9 / 4 | +5.74 |
| 0.50 | 12 | 86.96% | 7.87 | 9.13 | 5.50 | 0 / 9 / 3 | +4.91 |
| 0.55 | 9 | 86.96% | 7.87 | 9.13 | 5.50 | 0 / 6 / 3 | +4.91 |
| 0.60 | 6 | 95.65% | 4.04 | 5.40 | 1.50 | 0 / 5 / 1 | +1.09 |
| 0.65 | 5 | 100.00% | 2.96 | 3.73 | 1.50 | 0 / 5 / 0 | 0.00 |
| 0.75 | 3 | 100.00% | 2.96 | 3.73 | 1.50 | 0 / 3 / 0 | 0.00 |
| 0.99 | 2 | 100.00% | 2.96 | 3.73 | 1.50 | 0 / 2 / 0 | 0.00 |

No threshold produces a win over the rule tier.
Lowering confidence adds losses; raising confidence produces ties until all evaluation units fall back.
The gate pass at 0.65 is entirely a fallback pass.

## Experiment 2: Held-out synthetic corpus test split

The corpus test split has 1,623 rows over 5 held-out domains.
The test split is domain-disjoint but shares generator templates with train, so these numbers measure in-distribution quality, not transfer to real briefs.

### Part-level results on 1,623 held-out rows

| Metric | Rule tier | Learned only | Gated at 0.65 |
|---|---:|---:|---:|
| Leaf micro precision | 34.37% | 77.67% | 62.98% |
| Leaf micro recall | 85.48% | 90.11% | 93.36% |
| Leaf micro F1 | 49.03% | 83.43% | 75.22% |
| Leaf macro F1 | 53.82% | 83.72% | 75.18% |
| Exact row rate | 10.97% | 58.84% | 52.87% |
| Derived tops all within one step | 28.34% | 78.50% | 71.10% |
| Derived tops weighted MAE | 26.48 | 5.39 | 8.98 |

| Comparison | Metric | 95% bootstrap interval |
|---|---|---:|
| Gated versus rule | Leaf micro F1 | [+24.58 pp, +27.79 pp] |
| Learned versus rule | Leaf micro F1 | [+32.60 pp, +36.23 pp] |
| Gated versus learned | Leaf micro F1 | [-9.64 pp, -6.91 pp] |

Gated beats the rule tier on 969 rows, ties on 584 and loses on 70.
The learned heads clearly add quality over the rule tier on this in-distribution split.
The fallback threshold lowers that quality relative to learned-only.

| Part subset | Rows | Rule micro F1 | Learned micro F1 | Rule exact rate | Learned exact rate |
|---|---:|---:|---:|---:|---:|
| Below confidence threshold | 440 | 47.98% | 64.00% | 5.45% | 27.50% |
| At or above threshold | 1,183 | 49.38% | 90.22% | 13.02% | 70.50% |

On the 440 below-threshold rows, the fallback to the rule tier replaces a 64.00 percent learned F1 with a 47.98 percent rule F1.

| Threshold | Non-fallback share | Leaf micro F1 | Leaf macro F1 |
|---:|---:|---:|---:|
| 0 | 100.00% | 83.43% | 83.72% |
| 0.30 | 92.79% | 81.55% | 81.69% |
| 0.50 | 83.30% | 78.89% | 77.81% |
| 0.60 | 76.22% | 76.35% | 75.70% |
| 0.65 | 72.89% | 75.22% | 75.18% |
| 0.80 | 63.52% | 71.92% | 73.17% |
| 0.95 | 38.20% | 62.04% | 66.31% |

The calibration threshold 0.65 is therefore a trade-off for evaluation safety, not a quality maximizer for this split.

### Multi-part scenario drafts on the test split (65 drafts)

Each draft has 4 to 6 parts and gold labels from the union of its parts.

| Metric | Rule tier | Learned only | Gated at 0.65 |
|---|---:|---:|---:|
| Draft top tolerance rate | 36.92% | 80.00% | 56.92% |
| Draft exact-tops rate | 0.00% | 38.46% | 20.00% |
| Mean weighted score error | 34.35 | 8.20 | 23.25 |
| Leaf micro F1 | 62.60% | 85.28% | 71.37% |
| Suggestion precision@3 | 97.44% | 97.95% | 97.95% |
| Suggestion recall@3 | 23.60% | 23.61% | 23.71% |

| Comparison | Metric | 95% bootstrap interval |
|---|---|---:|
| Gated versus rule | Mean weighted error | [-16.22, -6.66] |
| Gated versus rule | Top tolerance rate | [+7.69 pp, +32.31 pp] |
| Gated versus rule | Leaf micro F1 | [+5.67 pp, +12.48 pp] |
| Gated versus rule | Suggestion precision@3 | [0.00, +1.54 pp] |
| Gated versus rule | Suggestion recall@3 | [0.00, +0.33 pp] |
| Learned versus rule | Mean weighted error | [-31.09, -21.00] |
| Learned versus rule | Top tolerance rate | [+29.23 pp, +56.92 pp] |
| Learned versus rule | Leaf micro F1 | [+18.82 pp, +26.59 pp] |
| Gated versus learned | Mean weighted error | [+10.26, +19.83] |
| Gated versus learned | Leaf micro F1 | [-17.72 pp, -10.02 pp] |

Gated beats the rule tier on 22 drafts, ties on 40 and loses on 3.
Learned-only is better than gated on this split: the gated and learned leaf micro F1 interval is entirely negative, and the gated mean weighted error interval is entirely higher.

| Draft subset | Drafts | Rule leaf micro F1 | Learned leaf micro F1 | Rule top tolerance | Learned top tolerance | Rule mean weighted error | Learned mean weighted error |
|---|---:|---:|---:|---:|---:|---:|---:|
| Below 0.65 confidence | 38 | 62.33% | 82.65% | 36.84% | 76.32% | 34.55 | 8.82 |
| At or above 0.65 confidence | 27 | 62.98% | 89.21% | 37.04% | 85.19% | 34.07 | 7.33 |

The confidence distribution on the 65 test drafts has minimum 0, median 0.572 and maximum 0.9696, with 27 at or above 0.65.

## Quantitative Answer

### On the frozen evaluation distribution: no incremental quality benefit

- The calibrated system equals the rule tier at leaf level on all 23 units and on every metric in the table.
- Every non-fallback unit has the same leaf set and tops as the rule tier.
- The learned-only model has 0 wins, 11 ties and 12 losses against the rule tier by weighted error.
- The oracle selector also equals the rule tier, so no gating improvement can raise evaluation quality above the rule tier.
- Every fallback threshold from 0 to 0.99 produces 0 wins over the rule tier.
- The logistic regression adds model parameters, a dependency tree, a model cache and inference work while changing no final evaluation output.

### On the held-out synthetic corpus distribution: yes versus the rule tier

- Part-level leaf micro F1 rises from 49.03% to 83.43% for learned-only and 75.22% for gated.
- Multi-part scenario draft leaf micro F1 rises from 62.60% to 85.28% for learned-only and 71.37% for gated.
- These gains show the logistic regression learns the corpus distribution, but the corpus is template-constructed and domain-disjoint rather than independent real prompt prose.
- The gains do not transfer to the frozen evaluation fixtures.
- The calibrated fallback lowers learned-only quality on the synthetic test split because it substitutes the weaker rule tier below the threshold.

### Fallback boundary conclusion

The fallback boundary is doing protective work only on the out-of-distribution evaluation fixtures.
It turns learned errors into rule-tier outputs and makes the system safe enough for the mechanical gate.
That safety produces zero incremental quality on the deployment target and adds runtime complexity.
The calibrated threshold does not compare rule-tier quality against learned quality; it only keeps learned predictions whose own leaf confidence is high.
This explains why gating lowers quality on the synthetic test split while merely tying the rule tier on the frozen evaluation fixtures.

## Recommendation

### Decision: Reject production integration of the learned heads

The evidence does not support adding the logistic regression to the product.
The deterministic rule tier already matches or beats the calibrated learned system on every frozen evaluation metric and every evaluation unit.
The learned heads show real in-distribution gains on the synthetic corpus, but no gain on the frozen evaluation distribution and only added complexity on the user-facing path.
ADR 0008 therefore rejects production activation and keeps the rule tier as the shipped path.

### If Revisiting Later

- Require a positive learned-benefit guard on a frozen, consented, human-audited out-of-distribution prompt corpus.
- Require at least one improved evaluation unit over the rule tier, zero worsened units and at least one distinct non-fallback leaf output.
- Add a real deep-review or rewrite consumer trace that can disagree with the map.
- Compare calibration objectives against actual rule-tier quality on the target distribution before shipping a fallback threshold.
- Until then, keep `core`, the extension, the hook and product dependencies unchanged, and treat the learned tier as a research artifact.

## Appendix

### Raw Data

- `prototype/learned-tier/eval/results/boundary-stress.json`
- `docs/measurements/learned-tier-boundary-stress-2026-12-23/boundary-stress.json`
- `prototype/learned-tier/eval/stress-boundary.mjs`
- `prototype/learned-tier/model/learned-tier-model.json`
- `prototype/learned-tier/eval/fixtures/part-corpus.json`
- `prototype/learned-tier/corpus/audit/audit-report.json`

### Known Issues

- The frozen evaluation set has only 23 units and 5 non-fallback units, so intervals are wide.
- The held-out synthetic corpus shares generator templates with train and is not an out-of-distribution real prompt set.
- The corpus audit is an independent blind agent review, not a human expert audit.
- The consumer metrics remain deterministic mocks.
- The trigger one-word negation staleness risk remains open and separate.

---

*Results documented on 2026-12-23. Decision recorded in ADR 0008 on 2026-12-23.*
