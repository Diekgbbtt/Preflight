# Realistic stress prompts show the confidence fallback discards learned gains

Status: accepted (2026-12-23, measurement learned-tier-realistic-stress-2026-12-23); activation rejection superseded for development promotion by ADR 0010 (2026-12-28)

Status note (2026-12-28): The decision text below is historical.
ADR 0010 supersedes the activation rejection for development promotion.
Prototype paths named below live on the experiment branches named in the measurement summaries.

ADR 0008 rejected production activation because the learned heads showed zero incremental benefit over the deterministic rule tier on the frozen evaluation fixtures.
A remaining caveat was that the synthetic v2 test split shared generator templates with training, so it could not show how the boundary behaves on new wording.
This analysis built a new 1,755-row realistic stress corpus with 8 new domains and 319 new templates, split into domain-disjoint and template-disjoint dev (883 rows) and confirm (872 rows) halves.
On the novel stress prompt distribution, learned-only beat the rule tier by large margins, the original draft-level confidence fallback discarded almost all of that gain, and a part-level rule-consensus hybrid validated on the locked confirm split.
The frozen evaluation target still failed under every learned policy tested, so production activation remains rejected.

## Decisions worked out

1. **Novel stress corpus:** 1,755 rows across 8 new domains, 72 multi-part drafts, 40 rubric leaves with minimum support 10 dev and 13 confirm.
   The 319 stress templates have zero exact or Jaccard-at-0.7 matches to the 670 v2 templates, and zero stress rows exactly match v2 rows.
   Five of 1,755 rows are near matches at Jaccard 0.7 or higher to v2 filled rows; median maximum row Jaccard is 0.33 dev and 0.31 confirm.
2. **Independent audit:** a blind reviewer labelled 122 sampled rows covering all 40 leaves.
   Exact set agreement is 103 of 122 (84.43%), micro F1 93.45%, macro F1 97.66%.
   The 19 disagreements are mostly convention boundaries for conditional-result clauses and affected-area mentions.
   This is agent review, not human expert review.
3. **Learned benefit on shifted synthetic prose:** on locked confirm, learned-only beats the rule tier by +37.35 points part leaf micro F1 (95% interval [+34.85, +39.88]) and +15.60 points draft leaf micro F1 ([+10.96, +19.88]).
   Draft weighted score error is 10.61 versus 29.75.
4. **Original confidence fallback is harmful on novel prompts:** at min-fired threshold 0.65 with draft-minimum confidence, only 4.13% of confirm rows and 16.67% of confirm drafts avoid fallback.
   Confirm part micro F1 stays at 29.48% against 28.41% for rule and 65.76% for learned-only.
   Below threshold, learned still beats rule on 262 of 333 confirm rows; on 30 below-threshold drafts, learned leaf F1 is 82.98% against 67.12% for rule.
   The boundary compares learned confidence to a fixed threshold, not learned quality against the rule reference.
5. **Part-level gates beat whole-draft gates but still lower quality:** at 0.65, part gating raises dev part micro F1 from 31.72% to 51.54%, but learned-only is 65.77%.
   No threshold over five confidence modes beats learned-only on dev.
6. **Rule-consensus hybrid gate:** if part confidence is below threshold, keep only learned leaves that agree with rule (`learned ∩ rule`) when that set is nonempty, else keep learned.
   Selected on dev at min-fired threshold 0.99; confirm part micro F1 is 67.49% against 65.76% learned-only (+1.73 points, interval [+0.16, +3.23]) and 28.41% rule.
   Confirm exact set rate is 52.06% against 42.89% learned-only (+9.17 points, interval [+6.77, +11.58]).
   Confirm draft weighted score error is 8.11 against 10.61 learned-only (-2.50, interval [-4.92, -0.06]) and 29.75 rule.
   Confirm draft leaf micro F1 is 85.60% against 84.08% learned-only; the interval [-1.68, +4.77] crosses zero.
7. **Frozen target still fails:** the selected hybrid scores 20.78 weighted MAE against 2.96 for rule, 60.87% all-tops tolerance against 100% for rule and 80.00% study leaf micro F1 against 85.86% for rule.
   The more conservative part min-fired 0.65 boundary scores 4.96 weighted MAE, 95.65% all-tops tolerance and 85.88% study leaf micro F1, still behind rule on weighted error and top tolerance.
   Only the original draft-level fallback matches rule on frozen fixtures, and only by falling back on almost every unit.
8. **Activation decision unchanged:** keep the deterministic rule tier as the production path and the learned tier as a research artifact.
   `core`, the extension, the hook and product dependencies stay unchanged.
   This ADR refines ADR 0008's explanation rather than reversing its rejection.
9. **Future learned-tier requirements:** evaluate every candidate on the frozen target distribution before activation, compare learned output against the rule reference instead of learned confidence alone, avoid whole-draft minimum confidence, and require a consented human-audited out-of-distribution corpus before product work.
   The hybrid gate is a research finding only and must not be wired into the engine or product.
10. **Trigger negation stays separate:** the one-word negation staleness risk remains open and unrelated to the labeller.

## Consequences

- `prototype/learned-tier/corpus/stress-domains.mjs`, `stress-templates.mjs` and `generate-stress-corpus.mjs` generate the frozen 1,755-row stress corpus at `prototype/learned-tier/eval/fixtures/stress-prompts.json`.
- `prototype/learned-tier/corpus/stress-corpus.check.mjs`, `audit-stress-sample.mjs` and `audit-stress-report.mjs` record the corpus checks and blind audit artifacts under `prototype/learned-tier/corpus/audit/`.
- `prototype/learned-tier/eval/stress-realistic.mjs` and `prototype/learned-tier/eval/results/stress-realistic.json` record the dev iteration, locked confirm evaluation, threshold sweeps, confidence analysis and frozen fixture check.
- `docs/measurements/learned-tier-realistic-stress-2026-12-23/results.md` records the tables, intervals, limitations and recommendation.
- The production recommendation from ADR 0008 stands: no learned-tier integration.
