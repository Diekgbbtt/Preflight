---
artifact: experiment-results
version: "1.0"
created: 2026-12-22
status: completed
---

# Experiment Results: Deterministic layered rule-tier prototype

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/rule-tier-2026-12-22/` and `prototype/rule-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | rule-tier-2026-12-22 |
| **Experiment Name** | Deterministic rule-tier labeller aligned to the layered rubric |
| **Status** | Completed; gate passed |
| **Duration** | 2026-12-22 (single day) |
| **Traffic Allocation** | Paired within draft: baseline product path versus deterministic layered rule-tier; no live model calls |
| **Total Sample Size** | 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 96 stress rows, 6 trigger scenarios; rules benchmark 214 vague and 250 good prompts (dev 153/186, held-out 61/64) |
| **Owner** | Repository owner; orchestrator: evaluation agent |
| **Design Doc** | `prototype/rule-tier/README.md`, ADR 0005 and the rule-tier prototype plan of 2026-12-22 |
| **Raw data** | `prototype/rule-tier/eval/results/results.json` (copy: `docs/measurements/rule-tier-2026-12-22/results.json`) |

The evaluation is mock-only for the consumer steps. No model calls and no live generative model calls were made. The prototype is throwaway, has no dependencies, keeps no persistent state and leaves `core` untouched.

## Hypothesis Recap

**Original Hypothesis:**

> A deterministic rule tier that adopts the layered rubric, uses existing rule signals plus rubric-derived per-leaf detectors, gates ambiguous-noun notes on detected-leaf absence and derives tops exactly through `deriveTops` can match or beat the current product path on quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity at bounded complexity.

**Success Criteria:**

- Quick suggestions relevance matches or beats baseline on precision@3 and recall@3.
- Quick score accuracy matches or beats baseline on top-pair accuracy and weighted-score MAE.
- Deep-review question accuracy matches or beats baseline on precision@3 and recall@3.
- Improved-prompt specificity delta matches or beats baseline.
- Error-injection stress stays within 20 percent relative degradation on all primary metrics.
- Trigger simulation has zero stale deliveries.
- Gate passes only when every criterion above passes.
- The rules benchmark is reported as a dev and held-out guardrail only and is not a hard gate criterion.

## Results

### Primary Metric: Quick suggestions relevance

Suite: 8 study-kit drafts. Baseline is the current `core/src/analyze.ts` `analyzeRules()` findings and questions. Treatment is the rule-tier top-3 ranked missing leaves. Cutoff is 3.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | 95% CI precision | 95% CI recall |
|---|---:|---:|---:|---|---|
| Control | 33.33% | 11.21% | 8 / 24 | 16.67 - 50.00% | 6.13 - 16.12% |
| Treatment | 95.83% | 39.21% | 23 / 24 | 87.50 - 100.00% | 28.94 - 51.12% |

**Observed Difference:** +62.50 percentage points on precision@3 and +28.00 percentage points on recall@3.

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation.
- Statistical significance: No.
- The treatment beats baseline on precision and recall, so this criterion passes.

**Interpretation:** Seven of eight drafts fill all three slots with gold gaps. `B-enhanced` fills two of three slots because the map misses the gold `Source of truth` leaf, so it offers that leaf as missing and misses the slot. The top-3 list is dominated by `consequents` leaves in every study-kit draft because the `consequents` detail band is 0 and the symbolic rank sorts weakest detail first. Precision and recall improve strongly, but the list is generic rather than draft-targeted.

### Primary Metric: Quick score accuracy

Suite: 15 cascade t0 cases with existing v3h truth. Baseline is the recorded product quick-lane median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`. Treatment uses rule-tier labels and exact symbolic `deriveTops`.

| Variant | Top-pair accuracy | Correct pairs | Mean abs step error | Weighted-score MAE |
|---|---:|---:|---:|---:|
| Control | 95.56% | 43 / 45 | 0.467 | 25.6 |
| Treatment | 100.00% | 45 / 45 | 0.200 | 11.2 |

**Observed Difference:** +4.44 percentage points on top-pair accuracy and -14.4 on weighted-score MAE.

| Top | Control correct | Treatment correct | Treatment mean signed delta |
|---|---:|---:|---:|
| context | 15 / 15 (100.00%) | 15 / 15 (100.00%) | +1.67 |
| changeReq | 15 / 15 (100.00%) | 15 / 15 (100.00%) | -0.67 |
| successCriterions | 13 / 15 (86.67%) | 15 / 15 (100.00%) | +0.67 |

**Statistical Significance:**
- p-value: not inferential; deterministic mock evaluation.
- Control 95% Wilson CI: 85.17 - 98.77%; treatment 95% Wilson CI: 92.13 - 100.00%.
- Statistical significance: No formal test; the treatment meets and exceeds the recorded baseline.

**Interpretation:** All 45 predicted top pairs sit within the ±5 tolerance. Seven cases match truth exactly on all three tops. The other eight cases differ by one band on one top: `catalog-strong` context 20 versus 15; `edit-strong` changeReq 15 versus 20; `answers-amend` context 20 versus 15; `gaps-fold` successCriterions 20 versus 15; `rules-benchmark` successCriterions 15 versus 10; `fewshot-rewrite` context 20 versus 15 and changeReq 15 versus 20; `guessed-file` context 10 versus 5; and `delegation-strong` context 20 versus 15. Two truth bands remain unreachable by `deriveTops` and still pass through tolerance: `guessed-file` context 5 maps to 10, and `rules-benchmark` successCriterions 10 maps to 15. The treatment therefore reaches the structural ceiling of the suite and beats the baseline, which missed `catalog-mid` and `fewshot-rewrite` successCriterions.

### Primary Metric: Deep-review questions accuracy

Suite: 2 recorded QA deep-v7 reviews (`A-start` to `A-partial`, `B-start` to `B-partial`), 3 questions each. Baseline targets are annotated from the recorded questions. Treatment questions are mock questions generated from rule-tier top-3 ranked missing leaves.

| Variant | Mean precision@3 | Mean recall@3 | Hits / slots | Irrelevant rate |
|---|---:|---:|---:|---:|
| Control | 66.67% | 23.61% | 4 / 6 | 33.33% |
| Treatment | 100.00% | 35.42% | 6 / 6 | 0.00% |

**Observed Difference:** +33.33 percentage points on precision@3 and +11.81 percentage points on recall@3.

**Interpretation:** Both partial drafts produce 3 gold-gap targets in the top three: `Named cross-component consequence`, `Decision settled or delegated` and `Work order`. Task A recall rises from 22.22% to 33.33% (3 / 9); Task B recall rises from 25.00% to 37.50% (3 / 8). Forbidden conditional and nonFunctional targets stay at 0%. The mocked questions are generic labels and do not prove deep-review quality.

### Primary Metric: Improved prompt specificity delta

Suite: 2 task pairs (`A-partial` to `A-enhanced`, `B-partial` to `B-enhanced`). Baseline is the recorded QA enhanced prompt. Treatment is a mock improvement appending the seeded answer paragraph when the rule-tier map reports a seeded trigger missing leaf.

| Variant | Task A delta | Task B delta | Mean delta | Gold facts start | Gold facts end |
|---|---:|---:|---:|---:|---:|
| Control | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |
| Treatment | +0.20 | +0.20 | +0.20 | 4 / 5 | 5 / 5 |

**Observed Difference:** 0.00.

**Interpretation:** Both arms add the omitted fact. The treatment trigger fires on both partial drafts because their missing lists contain trigger leaves such as `Named test or check`; this is a list-membership trigger, not a targeted diagnosis of the omitted fact. This criterion ties under the mocked rewrite and does not validate map specificity.

### Secondary Metrics

| Metric | Control | Treatment | Difference | Significant? |
|---|---:|---:|---:|---|
| Study-kit gold score top-pair accuracy (8 drafts) | not measured in same mock form | 100.00% (24 / 24) | descriptive | Not tested |
| Study-kit gold score per top | not measured in same mock form | context 8 / 8; changeReq 8 / 8; successCriterions 8 / 8 | descriptive | Not tested |
| Study-kit weighted-score MAE | not measured in same mock form | 4.5 | descriptive | Not tested |
| Calibration leaf recall on 4 QUICK_SYSTEM examples | reference labels | 75.86% (22 / 29) | descriptive | No formal test |
| Calibration leaf precision on 4 QUICK_SYSTEM examples | reference labels | 59.46% (22 / 37) | descriptive | No formal test |
| Lexicon study-kit matches suppressed by detected leaf | not applicable | 25 of 28 (89.29%) | descriptive | Not tested |
| Lexicon study-kit notes emitted | not applicable | 3 | descriptive | Not tested |
| Suggestion duplicate rate | 0% | 0% | 0 | Not tested |
| Suggestion malformed rate | 0% | 0% | 0 | Not tested |
| Deep forbidden-target rate | 0% | 0% | 0 | Not tested |
| Rules benchmark dev recall | not measured in this harness | 100.00% (153 / 153) | descriptive | Not gated |
| Rules benchmark dev false-alarm rate | not measured in this harness | 43.55% (81 / 186) | descriptive | Not gated |
| Rules benchmark held-out recall | not measured in this harness | 100.00% (61 / 61) | descriptive | Not gated |
| Rules benchmark held-out false-alarm rate | not measured in this harness | 45.31% (29 / 64) | descriptive | Not gated |
| Mean clean-map time | not measured in same mock form | 7.75 ms (62 ms for 8 drafts) | descriptive | Not tested |

### Guardrail Metrics

| Metric | Control | Treatment | Threshold | Status |
|---|---:|---:|---|---|
| Quick suggestions precision@3 and recall@3 | 33.33% / 11.21% | 95.83% / 39.21% | Match or beat baseline | Pass |
| Quick score top-pair accuracy and MAE | 95.56% / 25.6 | 100.00% / 11.2 | Match or beat baseline | Pass |
| Deep question precision@3 and recall@3 | 66.67% / 23.61% | 100.00% / 35.42% | Match or beat baseline | Pass |
| Improved specificity delta | +0.20 | +0.20 | Match or beat baseline | Pass, tied |
| Stress relative degradation | clean row | max 8.70% (`threshold_noise`) | At most 20% per mode | Pass |
| Trigger stale deliveries | 0 | 0 | Zero stale deliveries | Pass |
| Trigger one-word meaning edit | fresh | stale, no run scheduled | Recorded risk | Fail risk observation |
| Rules benchmark false alarms (dev / held-out) | not measured in this harness | 43.55% / 45.31% | Reported guardrail only | Recorded |
| Deterministic repeat on the same text | not applicable | true | Same labels and hash | Pass |
| Persistent state, model calls, dependencies | none in production | 0 persistent state, 0 model calls, 0 dependencies | Bounded prototype | Pass |
| Prototype source size | not applicable | 73.7 KB pure modules; 34.2 KB harness; 90.5 KB demo | Recorded complexity | Recorded |

Stress modes:

| Error mode | Rows | Mean suggestion precision@3 | Mean suggestion recall@3 | Mean score top accuracy | Max relative drop | Status |
|---|---:|---:|---:|---:|---:|---|
| detail_swap | 24 | 95.83% | 39.21% | 100.00% | 0.00% | Pass |
| part_drop | 24 | 95.83% | 39.21% | 91.67% | 8.33% | Pass |
| threshold_noise | 24 | 87.50% | 37.43% | 100.00% | 8.70% | Pass |
| false_present | 24 | 91.67% | 36.09% | 91.67% | 8.33% | Pass |

The rules benchmark uses the same `vague.jsonl` and `good.jsonl` data and FNV-1a 30% held-out split as `core/test/benchmark/rulesBenchmark.ts`. The judged decision is `shouldClarify = hardBlock || score < 65`. Findings on the dev split are `ambiguous-noun` (38 vague hits, 75 good hits) and `secret` (0 vague hits, 1 good hit). The held-out split has only `ambiguous-noun` (10 vague hits, 20 good hits). The one `secret` false alarm comes from the Django code line `password = ReadOnlyPasswordHashField(`, which matches the mirrored `SECRETS` assignment pattern.

## Segment Analysis

### By task and draft state: quick suggestions

| Segment | Control precision / recall | Treatment precision / recall | Difference | Significant? |
|---|---:|---:|---:|---|
| Task A: shop search | 25.00% / 6.35% | 100.00% / 41.82% | +75.00 pp precision | No |
| Task B: account settings | 41.67% / 16.07% | 91.67% / 36.61% | +50.00 pp precision | No |
| vague | 66.67% / 14.29% | 100.00% / 21.43% | +33.33 pp precision | No |
| partial | 33.33% / 11.81% | 100.00% / 35.42% | +66.67 pp precision | No |
| complete | 16.67% / 6.25% | 100.00% / 37.50% | +83.33 pp precision | No |
| enhanced | 16.67% / 12.50% | 83.33% / 62.50% | +66.67 pp precision | No |

### By score top: cascade t0

| Segment | Control correct | Treatment correct | Difference | Significant? |
|---|---:|---:|---:|---|
| context | 15 / 15 | 15 / 15 | 0 | No formal test |
| changeReq | 15 / 15 | 15 / 15 | 0 | No formal test |
| successCriterions | 13 / 15 | 15 / 15 | +2 | No formal test |

### Cascade per case: treatment tops versus truth

| Case | Truth context / changeReq / successCriterions | Treatment context / changeReq / successCriterions | Treatment total | Truth total |
|---|---|---:|---:|---:|
| catalog-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |
| catalog-mid | 15 / 15 / 15 | 15 / 15 / 15 | 75 | 75 |
| catalog-strong | 15 / 20 / 20 | 20 / 20 / 20 | 100 | 94 |
| edit-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |
| edit-strong | 20 / 20 / 20 | 20 / 15 / 20 | 88 | 100 |
| answers-amend | 15 / 20 / 15 | 20 / 20 / 15 | 94 | 88 |
| gaps-fold | 20 / 20 / 15 | 20 / 20 / 20 | 100 | 94 |
| rules-benchmark | 20 / 20 / 10 | 20 / 20 / 15 | 94 | 88 |
| fewshot-rewrite | 15 / 20 / 15 | 20 / 15 / 15 | 81 | 88 |
| guessed-file | 5 / 10 / 20 | 10 / 10 / 20 | 63 | 56 |
| delegation-strong | 15 / 20 / 15 | 20 / 20 / 15 | 94 | 88 |
| answers-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |
| gaps-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |
| rules-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |
| fewshot-vague | 10 / 10 / 0 | 10 / 10 / 0 | 38 | 38 |

### By study-kit draft: treatment score versus gold

| Draft | State | Treatment tops (context / changeReq / successCriterions) | Treatment total | Gold total |
|---|---|---|---:|---:|
| A-vague | vague | 10 / 0 / 0 | 13 | 13 |
| A-partial | partial | 20 / 15 / 20 | 88 | 88 |
| A-complete | complete | 20 / 15 / 20 | 88 | 88 |
| A-enhanced | enhanced | 20 / 15 / 20 | 88 | 88 |
| B-vague | vague | 10 / 0 / 0 | 13 | 13 |
| B-partial | partial | 20 / 15 / 20 | 88 | 88 |
| B-complete | complete | 20 / 15 / 20 | 88 | 88 |
| B-enhanced | enhanced | 20 / 20 / 20 | 100 | 88 |

### Lexicon notes and gating

The study-kit drafts produce 28 lexicon matches and 25 are suppressed because the shadowed leaf is detected. Three notes remain: `everything` as `Enumerated places` in `B-partial` and `B-enhanced`, and `error` as `Observed problem evidence` in `B-complete`. The cascade suite produces two notes: `the user` as `Beneficiary or applicability` in `catalog-mid`, and `every` as `Enumerated places` in `answers-amend`. No study-kit draft receives more than one note.

### Segment Insights

The score gain is broad and exact enough to clear the structural ceiling of the symbolic path. The top-3 suggestion gain is concentrated in the `consequents` leaves because `rankMissingLeaves` sorts by normalized top score and then by detail band, and `consequents` sits at band 0 on almost every study-kit draft. That yields high precision against gold gaps while returning nearly the same footprint list for vague and complete drafts. Context over-detection raises strong and mid drafts by one band in several cases, but the ±5 tolerance absorbs it. The two remaining weaknesses are the missed `Source of truth` slot on `B-enhanced` and the high rules-benchmark false-alarm rate.

## Visualization

Not applicable. The experiment is small and deterministic; tables carry the result.

## Learnings

### What We Learned

1. **Deterministic rubric-derived signals can match the cascade truth suite.** The prototype reaches 45 / 45 top pairs within tolerance and weighted MAE 11.2 against the 25.6 baseline without a model call. Exact `deriveTops` plus conditional-proof and contract detectors are enough to clear the gate.
2. **The gate is saturable because tolerance covers symbolic gaps.** `context` for `guessed-file` and `successCriterions` for `rules-benchmark` remain unreachable exact bands, but the prototype predicts the next band up and passes within ±5. This matches the prior draft-map learning that the baseline sits at the structural ceiling of the suite.
3. **Lexicon absence gating is strict.** Detected-leaf absence suppresses 25 of 28 study-kit matches. The remaining notes are coarse: `error` fires on `B-complete` even though the draft only names an inline UI error, and `everything` fires on both B drafts. The `absentWhen` signals also over-trigger on generic words such as `message` in `B-partial`.
4. **The rules benchmark exposes a false-alarm problem.** The `shouldClarify = hardBlock || score < 65` rule catches 100% of vague prompts but falsely flags 43.55% of good prompts on dev and 45.31% on held-out. Long detailed issue reports often score below 65 because the rule tier under-labels context, change request and proof on long prose. The single `secret` false alarm comes from a Django code assignment that matches the mirrored `SECRETS` pattern.
5. **Mocked consumers still do not validate specificity.** The improved-prompt delta ties at +0.20 because the trigger fires on any missing trigger leaf, and the top-3 missing list is the same footprint set for both partial tasks. Deep-review precision improves, but the questions are mock labels.
6. **Stress is well within the guardrail.** The worst relative drop is 8.70% on `threshold_noise` suggestion precision. Because clean maps already sit at 24 / 24 study top pairs, single-label perturbations move only a small number of rows.
7. **The prototype is small and deterministic.** It uses no dependencies, no model calls, no persistent state and 73.7 KB of pure modules. Clean maps average 7.75 ms over 8 drafts, and repeated analysis of the same text gives the same labels and hash.

### Surprising Findings

- **The best suggestion metric comes from a generic footprint ranking.** All eight study-kit drafts, except the B-enhanced slot miss, fill the top three with `consequents` leaves. High precision@3 therefore reflects the gold gap base rate more than targeting.
- **The rules tier beats the recorded product score baseline on its own suite.** The product baseline missed only two pairs, but the deterministic prototype reaches 45 / 45 because it catches `catalog-mid` and `fewshot-rewrite` successCriterions and stays within tolerance everywhere else.
- **The stricter lexicon rule is much quieter than the core rule.** Matching plus detected-leaf absence leaves only three study-kit notes, versus the baseline's warnings on `Fix`, `Update`, `everything` and `error`. The prototype still keeps `everything` and `error` where the conditional leaf is genuinely absent.
- **The clarify threshold is the weak point, not the layered labels.** Vague prompt recall on the rules benchmark is perfect, but the score threshold over-flags detailed good reports.

### What We Still Don't Know

- Whether these detectors generalize beyond 15 curated cascade cases and 8 orchestrator-authored study-kit drafts.
- Whether real deep-review and rewrite consumers benefit from the ranked missing list when its top three are mostly footprint leaves.
- How to calibrate `shouldClarify` on the rules benchmark to reduce good-prompt false alarms without losing vague recall.
- Whether lexicon absence signals should use local window checks instead of whole-text regex matches for words such as `message` and `old`.
- How to fix the trigger one-word negation risk; it remains unchanged from the mirrored trigger state machine.

## Recommendation

### Decision: Proceed with the layered rule-tier direction; keep prototype code out of production

**Rationale:**
The deterministic rule-tier prototype passes all six mock gate checks. Quick score top-pair accuracy rises from 95.56% to 100.00%, weighted MAE falls from 25.6 to 11.2, quick suggestion precision@3 rises from 33.33% to 95.83%, deep-review precision@3 rises from 66.67% to 100.00%, specificity ties at +0.20 and the worst stress drop is 8.70%. The prototype has no dependencies, no model calls and no persistent state. The result validates ADR 0005: the rule tier can adopt the layered rubric and share its tops, details, leaves and weighted score.

### If Proceeding

- **Do not ship prototype files.** Keep `prototype/rule-tier/` as throwaway evidence and keep `core` untouched until a production ticket defines the port.
- **Port the architecture, not the fixture prose.** Move the layered state, exact `deriveTops`, `rankMissingLeaves` and detected-leaf-gated lexicon notes behind the production `analyze()` seam.
- **Calibrate `shouldClarify` before release.** The rules benchmark shows 43.55% dev and 45.31% held-out false alarms on good prompts. Tune on dev only, then verify on held-out without moving the frozen evaluation gate.
- **Tighten lexicon absence checks.** Evaluate window-scoped checks for `absentWhen` and review the `SECRETS` assignment pattern that flags `password = ReadOnlyPasswordHashField(`.
- **Add a discriminating consumer check.** Replace the mocked deep and improve consumers with at least one real trace that can disagree with the map before claiming specificity benefit.
- **Keep the trigger negation risk open.** The one-word negation edit still becomes stale without scheduling a run.

## Next Steps

| Action | Owner | Due Date |
|---|---|---|
| Preserve `prototype/rule-tier/` and the raw results on the branch | Evaluation agent | Done |
| Record the passed gate, guardrails and caveats in this report | Evaluation agent | 2026-12-22 |
| Open a production ticket for the layered rule tier behind `analyze()` | Owner | Next planning cycle |
| Calibrate `shouldClarify` and lexicon windowing on rules-benchmark dev; verify held-out | Owner | Before production release |
| Add a discriminating real-consumer evaluation for deep questions and improved prompts | Owner | Before UI adoption |

## Appendix

### Raw Data

- `prototype/rule-tier/eval/results/results.json`
- `docs/measurements/rule-tier-2026-12-22/results.json`
- Fixtures reused by path: `prototype/draft-map/eval/fixtures/`
- Cascade cases: `scripts/five-axis-cases.jsonl` and `scripts/grader-pathology-v3h-truth.json`
- Recorded baseline: `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json`
- Rules benchmark data: `core/test/benchmark/vague.jsonl` and `core/test/benchmark/good.jsonl`
- Logic demo: `prototype/rule-tier/logic-demo.html`
- Demo generator: `prototype/rule-tier/build-demo.mjs`

### Statistical Methodology

- Design: paired baseline and treatment per seeded draft or case.
- Intervals: Wilson 95 percent intervals for score hit rates; bootstrap 95 percent intervals over per-draft means for suggestion precision and recall with 2,000 resamples and deterministic seed 20261222.
- No p-values are used as decision evidence because the mock outputs are deterministic except for the three fixed error-injection seeds.
- Sample size: 8 study-kit drafts; 15 cascade truth cases; 2 deep-review pairs; 2 improved-prompt pairs; 96 stress rows; 6 trigger scenarios; 464 rules-benchmark prompts.
- Rules benchmark split: FNV-1a hash modulo 100 below 30 is held-out; 153 vague and 186 good dev prompts, 61 vague and 64 good held-out prompts.
- Detector phrase tables were authored from the rubric leaf labels, synonyms, definitions and lexicon absence signals before the evaluation run. They were not tuned on the evaluation fixtures.

### Known Issues

- Gold annotations for the 8 study-kit drafts are orchestrator-authored from the briefings, hidden tests and rubric definitions, not independent human truth.
- Baseline suggestion targets, recorded deep-question targets and the v3h cascade truth were mapped or authored by the orchestrator.
- The treatment deep questions and improved prompt are mocked consumers, not live LLM outputs.
- The cascade truth has two bands unreachable by symbolic `deriveTops`; the ±5 tolerance is what allows 45 / 45.
- The top-3 missing list is dominated by `consequents` leaves, so quick-suggestion precision overstates targeting.
- The rules benchmark false-alarm rate is high and is reported as a guardrail only, not a gate.
- The mirrored `SECRETS` regex flags one code assignment as a secret; the mirrored trigger state machine retains the one-word negation staleness risk.
- The lexicon `absentWhen` signals are whole-text regexes and can fire on unrelated words such as `message`.

---

*Results documented on 2026-12-22. Decision recorded on 2026-12-22.*
