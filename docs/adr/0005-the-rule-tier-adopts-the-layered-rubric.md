# The rule tier adopts the layered rubric

Status: accepted (2026-12-22, measurement draft-map-shallow-heads-2026-12-22)

The rule tier (`analyze()` in `core/src/analyze.ts`) scored a draft on four dimensions: Target, Action, Scope and Done, 0-25 each.
The model rubric (quick lane, rubric v3) is layered: three tops, six details, 40 leaf labels, a count-derived cross-check and the 25/50/25 weighted collective score.
The cascade left the four rule dimensions unchanged and only replaced the rule-tier vague-word list with the ambiguous-noun lexicon.

A throwaway two-phase draft-map labeller was evaluated as an alternative route to layered part labels.
It combined lazy local MiniLM part embeddings with 49 shallow hierarchical heads over a frozen 385-row corpus.
It failed the mock evaluation gate on quick score accuracy (top-pair accuracy 28.89% against the 95.56% baseline; weighted-score MAE 162.0 against 25.6) and on the `part_drop` stress mode (28.57% relative degradation against the 20% guardrail).
The full report is `docs/measurements/draft-map-shallow-heads-2026-12-22/results.md`.
The shallow-head labeller is killed as a production candidate and stays in `prototype/draft-map` only.

Decision: the four-dimension rule tier retires, and the deterministic rule tier adopts the layered rubric.
The rule tier keeps its free, instant, no-model-call contract.
It shares the leaf attributes, details, tops, count-derived bands and weighted collective score with the model rubric.
The quick notes align to the layered rubric, and each note names the leaf attribute it shadows.

## Considered options

1. Keep the four rule dimensions and change only the ambiguous-word matching.
This was the original cascade scope.
It was rejected because the rule tier and the model rubric would keep two unrelated vocabularies and score formulas for the same draft.
2. Ship the learned shallow-head draft-map labeller.
It was rejected because it failed the mock evaluation gate by a wide margin and adds large local dependencies (508 MB prototype dependency tree and 23 MB model cache).
3. Replace the rule tier with a closed-set label-only model call behind the draft-map seam.
It was deferred because the rule tier must stay free, instant and deterministic.
4. Re-anchor the deterministic rule tier to the layered rubric.
This is the accepted option, and the rule-tier alignment is measured on the rules benchmark before production wiring.

## Consequences

- The rule tier and the model rubric share one rubric vocabulary and one weighted collective score.
- Rule scores, the checklist state and quick notes align to the layered bands and leaf labels.
- The four-dimension rule code, types and tests need a separate implementation change; the legacy hook tier, session context, study log schema and reply contracts stay unchanged in this decision.
- No rule-tier model call or learned labeller is added.
