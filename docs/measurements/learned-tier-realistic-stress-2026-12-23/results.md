---
artifact: experiment-results
version: "1.0"
created: 2026-12-23
status: completed
---

# Experiment Results: Realistic-prompt stress test of the learned-tier fallback boundary

Status note (2026-12-28): The activation rejection in this report is historical.
ADR 0010 supersedes the activation rejection for development promotion.
The measured results stay unchanged.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/learned-tier-realistic-stress-2026-12-23/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-realistic-stress-2026-12-23 |
| **Experiment Name** | Realistic synthetic prompt stress test of the learned-tier fallback boundary |
| **Status** | Completed; original fallback discards learned gains; part-consensus hybrid validates on locked confirm; frozen target still fails; production activation remains rejected |
| **Duration** | 2026-12-23 (single day) |
| **Traffic Allocation** | Paired per row and per draft: rule tier, learned-only, calibrated fallback, oracle, and boundary policy sweep |
| **Total Sample Size** | 1,755 new stress rows (883 dev, 872 confirm), 72 multi-part drafts (36 per split), 23 frozen evaluation units; 2,000 bootstrap resamples per interval |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/learned-tier/eval/stress-realistic.mjs`, `prototype/learned-tier/corpus/generate-stress-corpus.mjs` and ADR 0009 |
| **Raw data** | `prototype/learned-tier/eval/results/stress-realistic.json` |

This analysis is read-only over the frozen model artifact, frozen stress corpus and frozen evaluation fixtures.
It trains no model and makes no live generative model calls.
The question is whether the logistic regression delivers quality benefit over the deterministic rule tier on realistic prompt prose, and whether the confidence fallback boundary helps or hurts there.

**Answer:**
On two novel realistic prompt splits, learned-only beats the rule tier by a large margin, and the original learned-confidence fallback discards almost all of that gain.
A new part-level rule-consensus hybrid selected on dev improves over learned-only on the locked confirm split.
The frozen evaluation target still fails under every learned policy tested, so production activation of the learned heads remains rejected by ADR 0008 and ADR 0009.

## Why the stress corpus is different

The v2 corpus shared generator templates across train and test, so its test split could not test transfer to new wording.
The new stress corpus uses 8 new domains and 319 new prompt templates that do not reuse any v2 template.
Dev and confirm also use separate domains and separate template banks.

| Attribute | Dev | Confirm |
|---|---:|---:|
| Rows | 883 | 872 |
| Domains | 4: fleet, clinic, studio, classroom | 4: realty, payroll, eventplan, publishing |
| Multi-part drafts | 36 | 36 |
| Leaf rows | 592 | 580 |
| Directive rows | 48 | 48 |
| Scenario parts | 192 | 192 |
| Concrete brief parts | 19 | 20 |
| Vague negative rows | 32 | 32 |
| Minimum leaf support | 10 | 13 |

Novelty checks against the v2 corpus:

- Exact row matches with v2 rows: 0 of 1,755.
- Template matches with the 670 v2 templates: 0 of 319.
- Templates with token Jaccard at or above 0.7 to any v2 template: 0.
- Row-level near matches at Jaccard 0.7 or higher against v2 filled rows: 5 of 1,755.
- Median maximum row Jaccard to any v2 row: 0.333 dev and 0.312 confirm.
- P90 maximum row Jaccard to any v2 row: 0.500 dev and 0.533 confirm.

Labels are constructive repository-authored labels under `corpus/audit/label-guide.md`.
An independent blind reviewer labelled 122 sampled rows covering all 40 leaves.

| Audit metric | Value |
|---|---:|
| Reviewed rows | 122 |
| Exact set matches | 103 (84.43%) |
| Micro precision | 91.28% |
| Micro recall | 95.73% |
| Micro F1 | 93.45% |
| Macro F1 | 97.66% |
| Exact rate dev | 82.76% |
| Exact rate confirm | 85.94% |

Most of the 19 disagreements are convention boundaries in the guide.
Examples are whether "Show/Display" in a conditional-result clause also counts Capability, and whether an obligation sentence that names a product area also counts Affected area.
This is independent agent review, not a human expert audit.

## Experiment 1: Dev split and boundary iteration

The dev split drove all policy iteration and selection.
The confirm split was locked and evaluated once with the selected policy.

### Headline arms on dev

| Metric | Rule tier | Learned only | Calibrated draft fallback 0.65 | Oracle |
|---|---:|---:|---:|---:|
| Part leaf micro precision | 19.84% | 55.41% | 20.21% | 56.99% |
| Part leaf micro recall | 73.13% | 80.89% | 73.60% | 83.35% |
| Part leaf micro F1 | 31.21% | 65.77% | 31.72% | 67.69% |
| Part exact set rate | 4.19% | 40.77% | 5.21% | 41.79% |
| Part weighted score MAE | 27.71 | 6.57 | 27.20 | 6.29 |
| Draft leaf micro F1 | 64.10% | 82.76% | 65.69% | 81.63% |
| Draft weighted score MAE | 29.75 | 13.81 | 28.00 | 12.64 |
| Draft all-tops within one step | 33.33% | 75.00% | 38.89% | 75.00% |
| Draft win / tie / loss versus rule | n/a | 28 / 3 / 5 | 3 / 33 / 0 | 28 / 8 / 0 |
| Row win / tie / loss versus rule | n/a | 757 / 91 / 35 | 17 / 865 / 1 | 757 / 126 / 0 |
| Non-fallback rows | n/a | 100.00% | 2.04% | n/a |
| Non-fallback drafts | n/a | 100.00% | 8.33% | n/a |

The calibrated fallback accepts only 18 of 883 rows and 3 of 36 drafts on dev.
Draft confidence is the minimum part confidence, so one uncertain part rejects the whole draft.

### Confidence boundary behaviour on dev

| Subset at min-fired threshold 0.65 | Rows | Learned micro F1 | Rule micro F1 | Learned better / tie / worse |
|---|---:|---:|---:|---|
| Below threshold | 326 | 40.93% | 25.34% | 269 / 37 / 20 |
| At or above threshold | 557 | 78.05% | 34.44% | 488 / 54 / 15 |

Below the threshold, learned predictions are still much better than rule predictions on 269 of 326 rows.
On drafts below threshold, learned leaf micro F1 is 82.21% against 64.06% for rule, and mean weighted error is 13.94 against 29.42.
Confidence ranks learned quality upward, but it does not rank learned against rule.
Falling back to rule replaces stronger predictions with weaker ones.

Learned predictions are empty on 128 dev rows.
Of those rows, 102 have non-empty gold labels and 118 trigger rule leaves, yet rule beats learned on only 3 of the 128 rows.
Empty learned predictions include 32 truly vague rows where the empty output is correct.

### Iteration: boundary policy families

The sweep covered five confidence modes (`min-fired`, `log-likelihood`, `mean-margin`, `mean-certainty`, `max-prob`), five gates and 42 thresholds.
Gates are:

- `draft`: current engine boundary; fallback whole draft when minimum part confidence is below threshold.
- `part`: select learned or rule per part by that part's confidence.
- `draft-nonempty`: like `draft`, but an empty learned draft stays empty.
- `part-nonempty`: like `part`, but empty learned parts stay empty.
- `part-common`: use learned when confidence is at or above threshold; otherwise keep learned leaves confirmed by rule (`learned ∩ rule`) when that set is nonempty, else keep learned.

Selected dev comparisons at fixed boundaries:

| Policy | Part micro F1 | Part exact | Draft micro F1 | Draft weighted MAE | Draft all-tops within | Rows keeping full learned set |
|---|---:|---:|---:|---:|---:|---:|
| Rule tier | 31.21% | 4.19% | 64.10% | 29.75 | 33.33% | 0.00% |
| Calibrated draft min-fired 0.65 | 31.72% | 5.21% | 65.69% | 28.00 | 38.89% | 2.04% |
| Part min-fired 0.65 | 51.54% | 36.58% | 73.98% | 23.75 | 50.00% | 63.08% |
| Part-nonempty min-fired 0.65 | 55.35% | 38.39% | 77.13% | 20.44 | 58.33% | 77.58% |
| Part-common min-fired 0.65 | 66.67% | 42.70% | 83.86% | 13.44 | 75.00% | 89.01% |
| Part-common min-fired 0.99 (selected) | 69.36% | 51.42% | 87.23% | 9.92 | 83.33% | 75.42% |
| Learned only | 65.77% | 40.77% | 82.76% | 13.81 | 75.00% | 100.00% |
| Oracle between full learned and rule maps | 67.69% | 41.79% | 81.63% | 12.64 | 75.00% | n/a |

No confidence threshold on `draft`, `part`, `draft-nonempty` or `part-nonempty` beats learned-only on dev.
Part-level gating is much better than whole-draft gating, but still discards quality.
The selected `part-common` policy beats learned-only and even exceeds the row oracle over full learned and rule maps, because it creates a hybrid subset output that the two-map oracle cannot produce.
It improves part micro F1 by 3.59 points, exact set rate by 10.65 points and draft micro F1 by 4.47 points over learned-only on dev.

Selection rule, fixed before confirm was opened:
Among dev-sweep candidates that improve part leaf micro F1 over rule, do not lower draft leaf micro F1, and do not raise draft weighted score error, select highest part micro F1, then draft micro F1, then lowest draft weighted error, then higher threshold.
The sweep selected `part-common`, mode `min-fired`, threshold `0.99`.

### Dev paired bootstrap

| Comparison | Metric | Observed difference | 95% bootstrap interval |
|---|---|---:|---|
| Selected versus rule | Part leaf micro F1 | +38.15 pp | [+35.70, +40.56] pp |
| Selected versus rule | Draft leaf micro F1 | +23.13 pp | [+18.19, +28.46] pp |
| Selected versus rule | Draft weighted MAE | -19.83 | [-25.47, -14.00] |
| Learned-only versus rule | Part leaf micro F1 | +34.56 pp | [+32.28, +37.03] pp |
| Learned-only versus rule | Draft leaf micro F1 | +18.66 pp | [+14.15, +23.34] pp |
| Selected versus learned-only | Part leaf micro F1 | +3.59 pp | [+2.43, +4.76] pp |
| Selected versus learned-only | Part exact set rate | +10.65 pp | [+8.38, +13.02] pp |
| Selected versus learned-only | Draft leaf micro F1 | +4.47 pp | [+1.91, +7.22] pp |
| Selected versus learned-only | Draft weighted MAE | -3.89 | [-7.33, -0.78] |
| Selected versus learned-only | Draft top tolerance rate | +8.33 pp | [0.00, +19.44] pp |

## Experiment 2: Locked confirm split

The confirm split uses new domains and new templates and was evaluated once with the dev-selected policy.

### Headline arms on confirm

| Metric | Rule tier | Learned only | Calibrated draft fallback 0.65 | Selected part-common 0.99 | Oracle |
|---|---:|---:|---:|---:|---:|
| Part leaf micro precision | 18.57% | 57.00% | 19.39% | 65.08% | 59.80% |
| Part leaf micro recall | 60.40% | 77.68% | 61.44% | 70.09% | 79.39% |
| Part leaf micro F1 | 28.41% | 65.76% | 29.48% | 67.49% | 68.22% |
| Part leaf macro F1 | 40.95% | 67.45% | 41.34% | 68.86% | 69.97% |
| Part exact set rate | 3.10% | 42.89% | 5.16% | 52.06% | 43.58% |
| Part weighted score MAE | 24.08 | 6.60 | 23.20 | 5.22 | 5.79 |
| Draft leaf micro precision | 55.07% | 79.66% | 57.70% | 89.30% | 76.32% |
| Draft leaf micro recall | 90.53% | 89.02% | 89.39% | 82.20% | 87.88% |
| Draft leaf micro F1 | 68.48% | 84.08% | 70.13% | 85.60% | 81.69% |
| Draft leaf macro F1 | 64.38% | 80.14% | 65.13% | 78.76% | 75.70% |
| Draft weighted score MAE | 29.75 | 10.61 | 27.81 | 8.11 | 10.61 |
| Draft all-tops within one step | 41.67% | 61.11% | 47.22% | 72.22% | 61.11% |
| Draft exact tops | 13.89% | 36.11% | 22.22% | 50.00% | 36.11% |
| Suggestion precision@3 | 100.00% | 98.15% | 99.07% | 98.15% | 99.07% |
| Suggestion recall@3 | 26.53% | 26.02% | 26.30% | 26.02% | 26.25% |
| Draft win / tie / loss versus rule | n/a | 26 / 10 / 0 | 4 / 32 / 0 | 29 / 5 / 2 | 26 / 10 / 0 |
| Row win / tie / loss versus rule | n/a | 739 / 89 / 44 | 34 / 837 / 1 | 766 / 87 / 19 | 739 / 133 / 0 |
| Non-fallback rows | n/a | 100.00% | 4.13% | 75.34% kept full learned | n/a |
| Non-fallback drafts | n/a | 100.00% | 16.67% | 36/36 retain learned | n/a |

The selected policy modifies about 24.7% of confirm rows by pruning learned leaves to the rule-confirmed intersection; the other 75.3% keep the full learned set.
All 36 confirm drafts retain learned output; 32 of 36 are pruned on at least one part.

### Confidence boundary behaviour on confirm

| Subset at min-fired threshold 0.65 | Rows | Learned micro F1 | Rule micro F1 | Learned better / tie / worse |
|---|---:|---:|---:|---|
| Below threshold | 333 | 41.00% | 24.40% | 262 / 48 / 23 |
| At or above threshold | 539 | 78.47% | 30.70% | 477 / 41 / 21 |

On confirm drafts below threshold, learned leaf micro F1 is 82.98% against 67.12% for rule, and mean weighted error is 11.70 against 32.33.
The calibrated draft fallback accepts only 36 of 872 rows and 6 of 36 drafts.

### Confirm paired bootstrap

| Comparison | Metric | Observed difference | 95% bootstrap interval |
|---|---|---:|---|
| Selected versus rule | Part leaf micro F1 | +39.08 pp | [+36.36, +41.83] pp |
| Selected versus rule | Part exact set rate | +48.96 pp | [+45.53, +52.29] pp |
| Selected versus rule | Draft leaf micro F1 | +17.12 pp | [+12.15, +22.08] pp |
| Selected versus rule | Draft weighted MAE | -21.64 | [-27.47, -15.64] |
| Selected versus rule | Draft top tolerance rate | +30.56 pp | [+16.67, +47.22] pp |
| Learned-only versus rule | Part leaf micro F1 | +37.35 pp | [+34.85, +39.88] pp |
| Learned-only versus rule | Draft leaf micro F1 | +15.60 pp | [+10.96, +19.88] pp |
| Learned-only versus rule | Draft weighted MAE | -19.14 | [-24.67, -13.83] |
| Selected versus learned-only | Part leaf micro F1 | +1.73 pp | [+0.16, +3.23] pp |
| Selected versus learned-only | Part exact set rate | +9.17 pp | [+6.77, +11.58] pp |
| Selected versus learned-only | Draft leaf micro F1 | +1.52 pp | [-1.68, +4.77] pp |
| Selected versus learned-only | Draft weighted MAE | -2.50 | [-4.92, -0.06] |
| Selected versus learned-only | Draft top tolerance rate | +11.11 pp | [+2.78, +22.22] pp |
| Selected versus learned-only | Suggestion precision@3 | 0.00 pp | [0.00, 0.00] pp |
| Selected versus learned-only | Suggestion recall@3 | 0.00 pp | [0.00, 0.00] pp |

The part-level gain and exact-set gain over learned-only survive on confirm.
Draft leaf micro F1 improvement is uncertain because the interval crosses zero.
Draft weighted error and top-tolerance rate improve with intervals excluding zero.
Rule fallback is not a quality benefit on either stress split.

### Error analysis notes

On dev, learned wins 757 rows, ties 91 and loses 35 against rule by symmetric leaf error; on confirm it wins 739, ties 89 and loses 44.
Rule wins concentrate in rows where learned over-fires extra leaves or maps a capability sentence to Beneficiary or applicability.
Learned-only remains weakest on rare footprint leaves such as Disambiguated reference (confirm F1 0 against rule 55.17%), Security obligation (11.76% against rule 0) and Negative requirement (37.84% against rule 86.15%).
The `part-common` hybrid keeps rule-confirmed learned leaves and therefore prunes some learned false positives while never injecting rule-only false positives.

## Experiment 3: Frozen evaluation fixtures

The same policies were evaluated on the 23 frozen draft-map evaluation units.
These units are the original deployment target and remain the release gate.

| Policy | Top-pair accuracy | All-tops within | Exact tops | Weighted MAE | Study leaf micro F1 | Win / tie / loss versus rule | Leaf sets identical to rule |
|---|---:|---:|---:|---:|---:|---|---:|
| Rule tier | 100.00% | 100.00% | 60.87% | 2.96 | 85.86% | n/a | 23/23 |
| Learned only | 78.26% | 60.87% | 34.78% | 21.57 | 79.19% | 0 / 11 / 12 | 7/23 |
| Calibrated draft min-fired 0.65 | 100.00% | 100.00% | 60.87% | 2.96 | 85.86% | 0 / 23 / 0 | 23/23 |
| Part min-fired 0.65 | 98.55% | 95.65% | 47.83% | 4.96 | 85.88% | 0 / 20 / 3 | 14/23 |
| Part-nonempty min-fired 0.65 | 88.41% | 82.61% | 47.83% | 12.91 | 86.75% | 0 / 17 / 6 | 11/23 |
| Part-common min-fired 0.99 (selected) | 78.26% | 60.87% | 47.83% | 20.78 | 80.00% | 2 / 10 / 11 | 8/23 |
| Oracle between full learned and rule maps | 100.00% | 100.00% | 60.87% | 2.96 | 85.86% | 0 / 23 / 0 | 23/23 |

The selected hybrid helps on the novel synthetic splits but is unsafe on the frozen evaluation target.
Even the more conservative part-level min-fired 0.65 boundary loses to rule on weighted MAE and all-tops tolerance, though it preserves study leaf F1.
Only the original draft-level fallback matches the rule tier on the frozen target, and it does so by falling back on almost every unit.

## Quantitative answer

1. On novel realistic synthetic prompts, the logistic regression delivers large quality gains over the deterministic rule tier.
   On confirm, learned-only improves part leaf micro F1 by 37.35 points and draft leaf micro F1 by 15.60 points, with bootstrap intervals excluding zero.
2. The original fallback boundary destroys those gains.
   At threshold 0.65 with draft-minimum confidence, only 4.13% of confirm rows and 16.67% of confirm drafts avoid fallback, and quality stays near the rule tier.
3. The cause is boundary design, not absence of learned quality.
   Below threshold, learned still beats rule on 262 of 333 confirm rows.
   Whole-draft minimum confidence compounds the problem on multi-part drafts.
4. Part-level gating is strictly better than draft-level gating but still hurts quality.
   No confidence threshold over five confidence modes recovers learned-only quality on dev.
5. A rule-consensus hybrid gate beats learned-only on the locked confirm split for part micro F1 (+1.73 points, CI [+0.16, +3.23]), exact set rate (+9.17 points, CI [+6.77, +11.58]) and draft weighted MAE (-2.50, CI [-4.92, -0.06]).
   Draft leaf micro F1 improvement is not significant (CI [-1.68, +4.77]).
6. The frozen evaluation target still rejects the learned tier.
   The selected hybrid scores 20.78 weighted MAE against 2.96 for rule and 60.87% all-tops tolerance against 100%.
7. Production activation remains rejected.
   The deterministic rule tier stays the shipped path; the learned tier stays a research artifact.

## Recommendation

### Decision: Keep the deterministic rule tier as production path

ADR 0008 already rejects production integration of the learned heads.
The new realistic stress evidence does not reverse that rejection because every learned policy fails the frozen evaluation target.
It does refine the explanation:
The learned heads produce real quality benefit on shifted synthetic prompt wording, but the learned-confidence fallback throws the benefit away, and neither the original boundary nor the new hybrid boundary transfers to the frozen target.

### If revisiting the learned tier

- Evaluate on the frozen target distribution first; a policy must beat or match the rule tier there, not only on template-shifted synthetic prose.
- Do not use whole-draft minimum confidence as the fallback boundary.
- Compare learned predictions against the deterministic rule reference instead of learned confidence alone.
- Keep the rule-consensus hybrid as a research candidate only; test on a consented, de-identified, human-audited out-of-distribution corpus before any product work.
- Keep `core`, the extension, the hook and product dependencies unchanged.

## Residuals and limitations

- The stress corpus is synthetic and repository-authored.
  It has novel domains and phrasings but still uses explicit rubric vocabulary, so it is not real user prompt prose.
- Five of 1,755 stress rows have Jaccard similarity at or above 0.7 to a v2 filled row; no template overlaps exist.
- The independent audit is agent review, not human expert review.
  19 of 122 audited rows disagree, mostly on conditional-result and affected-area conventions.
- The frozen evaluation set has only 23 units, so its intervals are not precise; its direction matches the previous ADR 0008 analysis.
- Part-level fallback uses rule detection on each part.
  Union of per-part rule labels differs from whole-draft rule detection on 4 of 36 dev drafts and 5 of 36 confirm drafts; a production part-level boundary needs consistent rule analysis.
- The rule-consensus hybrid is a post-hoc iteration from the dev sweep; confirm was held out and evaluated once, but the policy family was informed by dev error analysis.
- Deep-review and rewrite consumers remain deterministic mocks, and the trigger negation staleness risk stays open separately.

## Appendix

### Raw data

- `prototype/learned-tier/eval/results/stress-realistic.json`
- `prototype/learned-tier/eval/fixtures/stress-prompts.json`
- `prototype/learned-tier/eval/stress-realistic.mjs`
- `prototype/learned-tier/corpus/generate-stress-corpus.mjs`
- `prototype/learned-tier/corpus/audit/stress-audit-report.json`
- `prototype/learned-tier/corpus/audit/stress-blind-sample.json`
- `prototype/learned-tier/corpus/audit/stress-independent-labels.json`
- `docs/adr/0009-realistic-stress-prompts-part-consensus-gate.md`

### Reproduce

```bash
node prototype/learned-tier/corpus/generate-stress-corpus.mjs
node prototype/learned-tier/corpus/stress-corpus.check.mjs
node prototype/learned-tier/eval/stress-realistic.mjs
```

---

*Results documented on 2026-12-23. Decision recorded in ADR 0009 on 2026-12-23.*
