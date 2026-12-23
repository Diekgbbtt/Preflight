# Prompt eval cascade: impact maps

Method: `/Users/diekgbbtt/.agents/skills/map-dependencies/SKILL.md`.
Items are software components; edges carry direction, strength and evidence; cycles are reported, not silently linearized.
The component list from the mission's grounding files was re-verified against the tree before writing (all present; `analyze.ts` and `patterns.ts` added as the notes mechanism's real home).
Maps are ordered as the ticket lists the change requirements; each map is self-contained.
One full sentence per line in prose; edges live in tables.

## Map R1: the leaf-enum attribute model and the cross-check

Change requirement: the quick review's layered model with per-detail leaf attribute enums, attribute-label emission, and the count-derived cross-check.

Edges (dependent component, direction, strength, evidence):

| Component | Edge | Strength | Evidence |
|---|---|---|---|
| `core/src/types.ts` | defines the dimension types the schema validates | strong | the schema's parser is typed by `RubricDimensions`; the layered model retypes it |
| `core/src/schema.ts` | the reply schema, `parseDimensions`, the cross-check, `RUBRIC_VERSION` | core | the reply contract and the verifier live here |
| `core/src/review.ts` | `QUICK_SYSTEM` renders the enums; `buildReviewRequest` carries the reply schema | strong | the rubric is prompt-specified; the request builder selects the output schema |
| `core/src/quick.ts` | passes the parsed result through; no scoring of its own | weak | `FeedbackService.quick` only composes request and parse |
| `core/src/gate.ts` | freshness keys on `RUBRIC_VERSION` | strong | `isFreshScore` compares the stored version |
| `extension/src/panel.ts` | consumes the score report | strong | the panel renders and gates on it |
| `extension/src/protocol.ts` | the score message shape crosses to the webview | strong | the webview protocol serializes it |
| `extension/media/panel.js` | renders what the protocol sends | weak | display adapts in ticket 03 |
| `core/src/codexCli.ts`, `core/src/claudeCli.ts` | carry the response schema to the CLI | weak | structured output is passed through |
| `core/test/quickPrompt.test.ts`, `core/test/review.test.ts` | the prompt and parser seams | strong | the confirmed test seams |
| `scripts/grader-pathology/*` | the harness grades through the same contract | strong | `quick-review.ts` calls `buildReviewRequest` and `parseQuickReview` |
| `scripts/eval-grader-pathology.ts`, `scripts/debug-v3h-collapse.ts` | consume the profile and the parser | strong | the standing suites |
| `e2e/facade.ts` | the fake CLI must answer in the layered contract | strong | the walkthroughs' live edge |

Cycles: `schema.ts` imports types from `review.ts` while `review.ts` imports values from `schema.ts`.
This is the existing leaf-module arrangement (the schema keeps the JSON extraction so the value direction stays one-way); the cascade keeps it.
Critical path: `types.ts` to `schema.ts` to `review.ts` to `quick.ts` to `extension/src/panel.ts`.
Independent branches: the harness profile can be built after the contract lands without touching the panel.

Stale legacy to retire: the five-axis flat dimensions and their reply schema; the retired axes' names in the checklist display.
Few-shot regeneration: the quick examples are regenerated label-balanced.
Contamination audit (per `audit-data-contamination`): the evaluation records are the harness fixtures (`catalog-vague`, `edit-vague`, `guessed-file`, `catalog-mid`, and the four new seeds) and the review corpus.
The known match: the catalog-vague t0 draft is verbatim the v2 prompt's Vague example.
The pathway is the product prompt itself, which the harness prompts read from the same module.
Decision: the regenerated quick examples come from a disjoint domain (as the harness v3h prompt already does), verified by matching each example text against the fixture and corpus texts; no match may survive.

## Map R2: the weighted collective score (25/50/25)

Change requirement: the collective quality score math.

Edges:

| Component | Edge | Strength | Evidence |
|---|---|---|---|
| `core/src/schema.ts` | the formula computes the weighted total in the score path | core | `parseScore` sums today; the weighted formula replaces the sum |
| `core/src/gate.ts` | thresholds and freshness consume the total | strong | `GatePolicy` compares against the threshold; the level thresholds live beside it |
| `extension/src/panel.ts` | displays the total and colors levels | strong | the score state flows to the webview |
| `extension/src/protocol.ts` | the score message carries tops and total | strong | the protocol serializes the report |
| `extension/media/panel.js` | renders three tops instead of the checklist | weak | ticket 03 |
| `core/test/gate.test.ts` | the formula and threshold seam | strong | the confirmed seam |
| `scripts/grader-pathology/v3h.ts` | the harness gate constants align with the product mapping | weak | `V3H_CLEAR_AT` and `V3H_NEEDS_WORK_AT` mirror the proportional mapping |
| `e2e/suite/index.ts` | the send-gate walkthrough reads the total | weak | E4 |

Cycles: none.
Critical path: `schema.ts` to `gate.ts` to `extension/src/panel.ts`.
Independent branches: none; the formula sits on R1's contract.
Stale legacy to retire: the flat five-way sum.
Few-shot regeneration: none specific; the examples already carry the totals the formula must reproduce, so the regenerated examples are checked against the formula.

## Map R3: the ambiguous-noun lexicon for the quick notes

Change requirement: the quick notes move from rigid literal word matching to the literature-derived lexicon.

Edges:

| Component | Edge | Strength | Evidence |
|---|---|---|---|
| `core/src/patterns.ts` | hosts the lexicon | core | the word lists live here by design |
| `core/src/analyze.ts` | the vague-verb and subjective findings read the lists | strong | the findings' rules and messages come from these matches |
| `core/src/index.ts` | re-exports the analysis surface | weak | export plumbing only |
| `extension/src/panel.ts` | renders findings as highlights and notes | weak | rendering is unchanged; only the match set changes |
| `core/test/review-corpus.jsonl` and the rule corpus tests | the clarify and pass seam | strong | every rule change needs corpus cases per `CONTRIBUTING.md` |
| `scripts/quick-benchmark.ts` | the quick benchmark measures the rule tier | weak | the benchmark reads the same analyze path |

Cycles: none.
Critical path: `patterns.ts` to `analyze.ts` to the corpus tests.
Independent branches: this map has no dependency on R1, R2, R4 or R5; it can land in parallel.
Stale legacy to retire: the hand-picked vague-word list entries that the lexicon supersedes.
Few-shot regeneration: none; the rule tier has no examples.

## Map R4: the deep review adopts the layered checklist

Change requirement: the deep review's checklist adoption, the quick-score targeting chain, the relevance discrimination, the answered-question integration, and the instruction-document data copying.

Edges:

| Component | Edge | Strength | Evidence |
|---|---|---|---|
| `core/src/deepPrompt.ts` | the system prompt adopts the checklists, the chain, the scope rules and the concepts | core | the deep lane's reasoning is elicited here |
| `core/src/deepFeedback.ts` | the request gains the fresh quick score and passes instruction blocks | strong | the assembler and prompt builder are wired here |
| `core/src/schema.ts` | `DeepReview` and the deep reply schema | strong | the reply contract; `ready` already present |
| `core/src/questions.ts` | the Q&A facts the chain consumes | strong | `qaFrom` and the amendment note feed the bundle |
| `core/src/context.ts` | the bundle renders the Q&A | strong | the deep user message embeds it |
| `core/src/groundedOptions.ts` | option grounding is unchanged | weak | the contract stays |
| `core/src/deepView.ts` | renders the review for the panel | weak | display-only |
| `extension/src/panel.ts`, `extension/src/deepContext.ts` | the deep flow and the score lookup | strong | the panel owns the latest fresh score |
| `core/src/observability.ts` | the deep call is traced | weak | the trace seam already wraps provider calls |
| `core/test/deepPrompt.test.ts`, `core/test/deepFeedback.test.ts` | the deep seam | strong | the confirmed seam |
| `e2e/facade.ts` | the fake CLI's deep branch | strong | E2's live edge |

Cycles: none beyond the existing type-value arrangement.
Critical path: `schema.ts` (score type) to `deepFeedback.ts` (input) to `deepPrompt.ts` (text) to `extension/src/panel.ts` (wiring).
Independent branches: the instruction-document copying depends only on the existing `InstructionLoader` contract.
Stale legacy to retire: the deep prompt's uniform five-part checklist text that predates the layered enums.
Few-shot regeneration: the deep examples are regenerated label-balanced (issues present and absent, `ready` true and false).
Contamination audit: the deep examples must be disjoint from the harness fixtures and the deep captures' drafts; the current task-catalog example names this repository's domain and is replaced; each new example text is matched against the fixture set, the review corpus and the capture drafts, and no match may survive.

## Map R5: the rewriter template and the ablation

Change requirement: the rewrite's single responsibility, the placeholder ablation, the labeled-section template, the concepts, and the instruction-document data copying.

Edges:

| Component | Edge | Strength | Evidence |
|---|---|---|---|
| `core/src/review.ts` | `IMPROVE_SYSTEM`, the examples, the request builder and the parse | core | the rewrite lane lives here |
| `core/src/schema.ts` | the improve reply schema and version | strong | the contract and its version constant |
| `core/src/deepFeedback.ts` | supplies the review, the Q&A and the instruction block the rewrite consumes | strong | the improve request is built from the deep review and the answers |
| `extension/src/panel.ts` | the improve flow and the apply action | strong | the panel owns the flow |
| `core/test/improve.test.ts` | the rewrite seam | strong | the confirmed seam family |
| `e2e/facade.ts` | the fake CLI's improve branch and E3 | strong | the live edge |
| `docs/USAGE.md`, `CONTEXT.md` | user-facing behavior and vocabulary | weak | the placeholder vocabulary retires with the ablation |

Cycles: none.
Critical path: `review.ts` to `schema.ts` to `extension/src/panel.ts`.
Independent branches: the template and the concepts land together; the doc-data copying rides the existing instruction block plumbing.
Stale legacy to retire: the [placeholder] mechanism, its prompt lines, its examples, and the glossary's placeholder wording for the improved prompt.
Few-shot regeneration: the rewrite examples are regenerated label-balanced and placeholder-free.
Contamination audit: the rewrite examples must be disjoint from the harness fixtures and the corpus; the current login and pagination examples are generic but are re-checked by the same matching key, and no match may survive.

## Cross-map reconciliation

All five maps converge on one coherent design: the layered model is the single rubric source; the weighted formula and the cross-check consume its reply; the deep lane and the rewriter adopt its vocabulary; the notes lexicon is the only rule-tier change at the original scope.
No component keeps a five-axis legacy after ticket 02 retires the flat contract.
Rule-tier amendment (2026-12-23): the rule tier adopts the layered rubric and retires the four-dimension score, so the notes lexicon is no longer the only rule-tier change (ADR 0005; spec amendment).
The three few-shot example sets (quick, deep, rewrite) are regenerated under one contamination audit with one matching key (normalized draft text) against the fixture set, the review corpus, the capture drafts and each other.
