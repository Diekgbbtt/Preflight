# The rule tier adopts the layered rubric

Status: accepted (2026-12-23, measurement draft-map-typesafe-2026-12-23); implementation pending (2026-12-28)

Status note (2026-12-28): The decision text below is the accepted record.
The current code still scores four dimensions in `analyze()`.
The extension uses `analyzeRules()` for local findings and questions only.
Prototype paths named below live on the experiment branches named in the measurement summaries.

The rule tier (`analyze()` in `core/src/analyze.ts`) scored a draft on four dimensions: Target, Action, Scope and Done, 0-25 each.
The model rubric (quick lane, rubric v3) is layered: three tops, six details, 40 leaf labels, a count-derived cross-check and the 25/50/25 weighted collective score.
The cascade left the four rule dimensions unchanged and only replaced the rule-tier vague-word list with the ambiguous-noun lexicon.

Two throwaway draft-map labellers were evaluated as alternative routes to layered leaf labels.
The embedding MVP failed on leaf recall and quick score accuracy (`docs/measurements/draft-map-mvp-2026-12-22/results.md`).
The TypeSafe MVP replaced embeddings with one decision request of 40 leaf Nouls.
It raised leaf micro recall to 86.05% and micro precision to 75.51%, but it over-labelled `nonFunctional` and `target` and failed the quick score gate (top-pair accuracy 80.00% against the 95.56% baseline; weighted-score MAE 37.8 against 25.6).
The full report is `docs/measurements/draft-map-typesafe-2026-12-23/results.md`.
A calibration and 47-question applicability follow-up also failed quick score accuracy (75.56% and 68.89% against the 95.56% baseline); the report is `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md`.
After gold-label and truth reconciliation with median-of-3 repeats, fixed-0.7 ties the primary 11-case validated top-pair accuracy but still fails the all-15 and self-derived pools; the report is `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md`.
Both labellers stay out of production and in `prototype/draft-map`.

Decision: the four-dimension rule tier retires, and the deterministic rule tier adopts the layered rubric.
The rule tier keeps its free, instant, no-model-call contract.
It shares the leaf attributes, details, tops, count-derived bands and weighted collective score with the model rubric.
The quick notes align to the layered rubric, and each note names the leaf attribute it shadows.

## Considered options

1. Keep the four rule dimensions and change only the ambiguous-word matching.
This was the original cascade scope.
It was rejected because the rule tier and the model rubric would keep two unrelated vocabularies and score formulas for the same draft.
2. Ship a learned or hosted draft-map labeller.
It was rejected because both labellers failed the quick score gate and added external or large local dependencies; the hosted MVP also over-labelled leaves.
3. Replace the rule tier with a closed-set label-only model call behind the draft-map seam.
It was deferred because the rule tier must stay free, instant and deterministic.
4. Re-anchor the deterministic rule tier to the layered rubric.
This is the accepted option, and the rule-tier alignment is measured on the rules benchmark before production wiring.

## Consequences

- The rule tier and the model rubric share one rubric vocabulary and one weighted collective score.
- Rule scores, the checklist state and quick notes align to the layered bands and leaf labels.
- The four-dimension rule code, types and tests need a separate implementation change; the legacy hook tier, session context, study log schema and reply contracts stay unchanged in this decision.
- No rule-tier model call or learned labeller is added.
