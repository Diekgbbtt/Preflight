---
artifact: experiment-results
version: "1.0"
created: 2026-12-24
status: completed
---

# Experiment Results: v4 leaf redefinitions, adversarial label repair and retraining

Status note (2026-12-28): The activation rejection and shipped-path statements in this report are historical.
ADR 0010 supersedes them for development promotion, and the v4 definitions remain current.
The measured results stay unchanged.

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/learned-tier-v4-relabel-2026-12-24/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-v4-relabel-2026-12-24 |
| **Experiment Name** | Validated v4 leaf definitions, adversarial frozen-label repair, retraining and frozen-target re-evaluation of the 49 shallow-head draft-map labeller |
| **Status** | Completed; corpus integrity and fresh blind audits pass; frozen evaluation gate and learned-benefit guard still fail; production activation remains rejected |
| **Duration** | 2026-12-24 (single day) |
| **Traffic Allocation** | Same frozen splits and fixtures as the prior learned-tier experiments; fresh blind audits on both corpora |
| **Total Sample Size** | 10,073 corpus rows (6,824 train, 1,625 calibration, 1,624 test) over 31 domains; 1,755 stress rows (883 dev, 872 confirm); 122-row blind sample per corpus; 23 frozen evaluation units |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `docs/research/leaf-attribute-redefinitions-v4-proposal.md`, `prototype/learned-tier/README.md`, ADR 0008 and ADR 0009 |
| **Raw data** | `prototype/learned-tier/eval/results/results.json` and copies in this directory |

## Objective

The operator validated the enriched v4 definitions for all 40 rubric leaf attributes and the boundary rulings on 2026-12-24.
The approved next step was to promote those definitions, adversarially review the frozen constructive labels, repair the templates and corpus, then retrain, recalibrate and rerun evaluation, stress and workbench checks.
Production activation of the learned heads stays rejected while the frozen evaluation fixtures fail.
The deterministic rule tier remains the shipped path.

## Definition promotion

The validated definitions were promoted into four places:

- `prototype/learned-tier/corpus/audit/label-guide.md` with shared annotation rules, per-leaf definitions, Count when, Exclude, Boundaries, the Affected area defect guard and updated decision conventions.
- `prototype/rule-tier/rubric-snapshot.json` and `prototype/draft-map/rubric-snapshot.json` with the enriched definition fields kept identical.
- `core/src/rubric.ts` with required `definition`, `countWhen`, `exclude`, `boundaries` and optional `defectGuard` on every `LeafAttribute`.
- `prototype/rule-tier/rubric.mjs` and `prototype/draft-map/draft-map.mjs` prototype text generation, including the missing `successCriterions` detail gloss.

Two boundary inconsistencies found during the audit were corrected in the proposal, guide, snapshots and core rubric.
A source-of-truth sentence that adds a regression test now counts `What changes there` with `Named test or check`.
Reusing a named helper in a named code path now records the co-labelled `Surface`.

## Adversarial label audit

A fresh critical-thinking subagent audited the frozen labels against the validated v4 definitions.
It found systemic old-convention defects in both corpora:

- UI pages, views, forms, panels, controls and fields received `Surface` and generic UI changes received `What changes there`.
- Bare `Fix`, `Repair`, `Update` and `Change` requests received `Capability`, `Surface` and `What changes there`.
- Bare `Add <feature>` directives received `Capability` without a stated effective behavior.
- Failure and exception branches automatically received `Conditional behaviour with result`.
- Concrete test-code changes missed `What changes there`, while generic test sentences were treated inconsistently.
- Preservation statements phrased with negation were labelled `Negative requirement or non-goal` instead of `Contextual invariant`.
- Several Worked examples lacked a sample, mechanism and result.
- Worked examples such as `Example: a event...` had grammar or placeholder defects.
- Duplicate-safe generator suffixes could add an unrelated product area to a row and silently add `Affected area`.

The repair removed these conventions from both template banks.

## Corpus repair

| Area | Repair |
|---|---|
| Surface | All Surface frames and directives now name code files, paths, components, modules, helpers, handlers or routes. UI surfaces are Affected area or capability context only. |
| What changes there | All 21 leaf frames, the test-code frames and the directives now state concrete code-level changes: schema, field type, algorithm, helper extraction, parser, cache key, serializer, validator, index or concrete test code. |
| Capability | Bare Fix, Repair, Update and Change requests count Affected area only. Explicit behavior clauses, result verbs and test-code changes follow the v4 role tests. |
| Failure and exception | Failure branches no longer co-label Conditional behaviour with result. Missing data, invalid input, empty-result and no-match paths count Failure or exception behaviour and Capability where a show or display result is stated. |
| Negative and Contextual invariant | Preservation negations such as never delete existing entities and do not touch existing values now count Contextual invariant only. Tempting implementation flaws and scope exclusions stay Negative requirement or non-goal. |
| Named tests | Concrete add, write, cover and pin test-code changes count Named test or check and What changes there. Bare npm test, typecheck and suite commands count Named test or check only. |
| Worked examples | All Worked example frames unfold a concrete sample, the mechanism and the expected result. Placeholder and grammar defects were repaired. |
| Stress mirror | The stress template banks received the same v4 label repairs, including code-only Surface, failure versus Conditional, test-code changes, preservation negations and monitoring triggers. |
| Generator suffix | Deduplication now uses only bare product context or the row id, so a generated suffix cannot add an unrelated Affected area label. |

The guards live in `prototype/learned-tier/corpus/v4-label-guard.mjs` and run during both corpus generators.
`prototype/learned-tier/corpus/label-guard.check.mjs` checks all 947 template entries standalone.
The generator source version is `realistic-corpus-v3`.

### Repaired corpus invariants

| Item | Part corpus | Stress corpus |
|---|---:|---:|
| Rows | 10,073 | 1,755 |
| Split counts | 6,824 train / 1,625 calibration / 1,624 test | 883 dev / 872 confirm |
| Domains | 31 | 8 |
| Minimum leaf support | 63 / 15 / 15 | 10 dev / 9 confirm |
| Duplicate ids / duplicate texts | 0 / 0 | 0 / 0 |
| Consent and secret screen | pass | pass |
| Leakage guard removals | 2 near matches removed during generation | 0 reference matches removed |
| Subsequent reference leakage check | 0 exact / 0 near | not applicable |
| Row near matches to v2 rows | not applicable | 5 of 1,755 allowed by the frozen check |
| Exact template matches to v2 | not applicable | 0 of 319 |
| High-similarity templates at 0.7 or above | not applicable | 0 |

## Independent blind audits

Both blind samples were rebuilt from the repaired corpora.
Each fresh independent reviewer saw only the 122-row blind sample and the v4 label guide.
Neither reviewer read templates, generator code, corpus labels or provenance.

| Audit metric | Part corpus | Stress corpus |
|---|---:|---:|
| Reviewed rows | 122 | 122 |
| Exact label-set matches | 111 / 122 | 108 / 122 |
| Exact set rate | 90.98% | 88.52% |
| Micro precision | 94.44% | 92.64% |
| Micro recall | 97.45% | 98.05% |
| Micro F1 | 95.92% | 95.27% |
| Macro F1 | 95.60% | 96.62% |
| Supported leaves | 40 | 40 |
| Disagreements | 11 | 14 |
| Train / calibration / test exact rate | 90.32% / 93.33% / 90.00% | n/a |
| Dev / confirm exact rate | n/a | 94.83% / 82.81% |

The disagreements are boundary interpretations rather than old-convention failures.
They cluster around three choices: whether an implementation sentence that names a storage engine also counts `Platform or environment fact`, whether empty-result validation paths are Conditional or Failure or exception behaviour, and whether declarative result wording adds Outcome statement.
These are independent agent reviews, not human expert audits.

## Training and calibration

| Item | Pure primary | Hybrid ablation |
|---|---:|---:|
| Feature mode | embedding | embedding plus 40 rule-leaf indicators |
| Selected L2 | 0.0001 | 0.0001 |
| Epochs / batch / learning rate | 40 / 64 / 0.03 | 40 / 64 / 0.03 |
| Positive weighting | balanced | balanced |
| Selected alphaDetail / alphaTop | 0.50 / 0.15 | 0.50 / 0.15 |
| Selected global leaf threshold | 0.65 | 0.65 |
| Detail / top threshold | 0.60 / 0.45 | 0.65 / 0.50 |
| Fallback confidence mode | min-fired | min-fired |
| Calibrated fallback threshold | 0.60 | 0.80 |
| Model heads / parameters | 49 / 18,865 | 49 / 18,865 |
| Model hash | `b1cb5eb0d71cf4afe709f344b3cf743e6c7644301bf9e1cc3384054f81a426d3` | not serialized |
| Model artifact bytes | 113,703 | n/a |
| Calibration / test leaf micro F1 | 85.03% / 83.73% | not reported here / 84.42% |
| Test leaf macro F1 | 84.81% | 84.58% |

The pure held-out leaf metrics are slightly higher than the prior corpus run (83.73% micro against 83.43%; 84.81% macro against 83.72%).
All 40 leaf heads retain positive support and zero zero-F1 leaves.

## Primary evaluation against baseline and rule tier

| Metric | Product baseline | Rule-tier reference | Primary learned plus fallback |
|---|---:|---:|---:|
| Quick suggestions precision@3 | 33.33% | 95.83% | 91.67% |
| Quick suggestions recall@3 | 11.21% | 39.21% | 38.32% |
| Quick score top-pair accuracy | 95.56% | 100.00% | 86.67% |
| Quick score weighted MAE | 8.53 | 3.73 | 15.80 |
| Deep questions precision@3 | 66.67% | 100.00% | 100.00% |
| Deep questions recall@3 | 23.61% | 35.42% | 35.42% |
| Improved prompt specificity delta | +0.20 | +0.20 | +0.20 |
| Stress maximum relative drop | n/a | 8.33% | 8.33% |
| Trigger stale deliveries | n/a | 0 | 0 |

The primary system fails the frozen evaluation gate.
It misses quick-score accuracy against both the product baseline and the rule-tier reference.
The stricter checks also fail on quick suggestions and quick-score accuracy against the rule tier.

### Adoption guard and corpus integrity

| Check | Observed | Requirement | Status |
|---|---:|---|---|
| Non-fallback share | 34.78% (6 cascade cases, 2 study drafts) | at least 20% | pass |
| Non-fallback predictions within one step on all tops | false | all exact within tolerance | fail |
| Held-out part leaf micro F1 | 83.73% | at least 80% | pass |
| Zero leakage | true | true | pass |
| Manifest disjoint | true | true | pass |
| Consent valid | true | true | pass |
| Blind audit matches corpus hash | true | true | pass |
| Blind audit exact set rate | 90.98% | at least 85% | pass |
| Blind audit micro F1 | 95.92% | at least 90% | pass |

`gate.pass` is false, the adoption guard fails and `productionReady` is false.

## Stress evaluations

### Frozen fallback-boundary stress

| Arm | Top-pair accuracy | All-tops within tolerance | Weighted MAE | Study leaf micro F1 |
|---|---:|---:|---:|---:|
| Rule tier | 100.00% | 100.00% | 2.96 | 85.86% |
| Learned-only | 71.01% | 39.13% | 29.04 | 71.53% |
| Calibrated fallback | 91.30% | 78.26% | 11.39 | 86.63% |
| Part min-fired 0.65 boundary | 91.30% | 78.26% | 10.87 | 83.33% |

The learned-benefit guard still fails: 0 improved evaluation units, 7 worsened units and 16 ties.
No learned policy beats the deterministic rule tier on the frozen evaluation fixtures.
On the held-out synthetic test split the learned heads beat rule (83.73% against 38.36% part leaf micro F1), but this is in-distribution and does not transfer to the frozen target.

### Realistic-prompt stress

| Split / arm | Part leaf micro F1 | Part exact rate | Draft leaf micro F1 | Draft weighted MAE |
|---|---:|---:|---:|---:|
| Dev / rule | 30.82% | 2.04% | 61.18% | 36.61 |
| Dev / learned-only | 67.71% | 40.43% | 82.19% | 11.00 |
| Dev / selected | 69.28% | 46.89% | 82.48% | 13.69 |
| Confirm / rule | 27.55% | 1.83% | 64.40% | 36.31 |
| Confirm / learned-only | 68.28% | 44.84% | 81.36% | 12.08 |
| Confirm / selected | 70.29% | 53.10% | 81.90% | 11.22 |

The dev-selected policy is `part-common`, `mean-margin` at threshold 0.95.
On locked confirm it improves over rule by 42.74 points part leaf micro F1 and 17.50 points draft leaf micro F1, and improves over learned-only by 2.01 points part micro F1 with a bootstrap interval of [+0.67, +3.22] points.
The frozen evaluation target still fails for the selected arm: 29.83 weighted MAE against 2.96 for rule, 39.13% all-tops tolerance against 100%, and 69.63% study leaf micro F1 against 85.86%.
The part min-fired 0.65 boundary reaches 10.87 weighted MAE, 78.26% all-tops tolerance and 83.33% study leaf micro F1, still behind rule on weighted error and top tolerance.

## Workbench check

`node prototype/draft-map/workbench.check.mjs` passes against the retrained model.
The health contract reports `embedding-49-shallow-heads`, `Xenova/all-MiniLM-L6-v2` q8, 49 heads, 40 leaves, calibrated per-leaf thresholds, disabled fallback and client-owned lifecycle.
The evaluation response returns 40 Leaf Evidence rows with part ids, exact spans, raw and gated probabilities and thresholds.
Disposal clears all retained part vectors.

## Decision

Production activation of the learned heads remains rejected under ADR 0008 and ADR 0009.
The repaired labels improve label truth and held-out in-distribution quality slightly, but the frozen evaluation gate and learned-benefit guard still fail.
The deterministic rule tier remains the shipped path.
The learned tier remains a throwaway research prototype.

## Artifacts

- `prototype/learned-tier/corpus/audit/label-guide.md`
- `prototype/learned-tier/corpus/audit/audit-report.json`
- `prototype/learned-tier/corpus/audit/stress-audit-report.json`
- `prototype/learned-tier/corpus/v4-label-guard.mjs`
- `prototype/learned-tier/corpus/label-guard.check.mjs`
- `prototype/learned-tier/eval/fixtures/part-corpus.json`
- `prototype/learned-tier/eval/fixtures/stress-prompts.json`
- `prototype/learned-tier/eval/results/results.json`
- `prototype/learned-tier/eval/results/boundary-stress.json`
- `prototype/learned-tier/eval/results/stress-realistic.json`
- `prototype/learned-tier/model/learned-tier-model.json`
- `docs/research/leaf-attribute-redefinitions-v4-proposal.md`
