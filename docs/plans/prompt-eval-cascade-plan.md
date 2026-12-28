# Prompt eval cascade - master plan

Status: Phases 0, A, A2, B, C, D, E, F, G and H complete (operator green light 2026-12-11). QA residuals session closed as passed (owner accounting 2026-12-22): deterministic fixes landed; outcome-label QA session passed (pilot ceiling, no truth change); quick prompt v6 standing probes ran and the product panel gate failed at all-zero 6/15, so R1 stopped the t0, trajectory and benchmark suites; quick review lane being improved by a parallel agent.

The mission: a cascade of change requirements for the prompt evaluation system (quick review, deep review, prompt rewriter), grounded in `docs/research/five-axis-literature-corpus.md`, ending in extensive measurement.
This plan is the single source of workflow truth.
Update it at every phase exit.

## Phase map and blocking edges

| Phase | Depends on | Exit artifact | Status |
|---|---|---|---|
| Step 0: land research state | - | one commit with the full research state, gates green | DONE (commit `1eec3e8`) |
| A: intake and routing | Step 0 | classification + routing decision in this plan | DONE |
| A2: critical diagnosis (conditional) | A | diagnosed root cause with evidence in this plan | DONE (L1/L2/L3 confirmed) |
| B: grounding and clarification (grill-with-docs) | A (and A2 if run) | persisted feature descriptions, operator macro directions | DONE |
| C: route by fix profile (spec policy) | B | spec or amendments, tickets, assertions | DONE |
| D: impact maps | C | one persisted impact map per change requirement | DONE |
| E: attribute collection from literature | D | attribute enums + ambiguous-noun list persisted | DONE |
| F: implementation (tdd) | E | every cascade ticket green | DONE |
| G: measurement | F | persisted reports, resolved falsification gate | DONE (commit `1cf566e`, ship zone) |
| H: land, e2e, green light | G | operator green light | DONE (operator green light 2026-12-11; e2e green at `b3d4050`) |

Edges: B needs the A routing; E needs D's maps; F needs E's enums; G needs F; H needs G.
Phase A2 runs only if A classifies the work as needing diagnosis.

## Decisions (append-only)

- D0 (workflow, operator): no `dev` branch exists locally or on origin.
  The operator chose `main` as the integration branch.
  The cascade branch `feat/prompt-eval-cascade` is cut from main tip `95d754f`.
  Phase H merges back into `main` and rebuilds the stack from it.
- D1 (landing policy, operator): three-way merge for the 10 files changed on both sides since the research base, not a wholesale copy.
- D2 (landing base): the research tree was cut at main commit `e0913cd` (2026-12-07, PR #100 merge).
  Verified by matching every research-untouched file against main history and by the absence of research-only dirs at that commit.
- D3 (carry-over sets): plain-copy the 20 research-only artifacts plus 5 research-modified files main did not touch (`core/src/types.ts`, `core/test/gate.test.ts`, `core/test/review-corpus.jsonl`, `core/test/__snapshots__/quickPrompt.test.ts.snap`, `extension/test/instructionFiles.test.ts`).
- D4 (stale legacy): `extension/src/promptService.ts` and its test are byte-identical to the base and were deleted in main by the #113 legacy-deep-path cleanup.
  Not carried over; the research tree's references to them live in files main has since updated.
  No reference remains after the merge.
- D5 (merged field model): deep lane follows main's #91 folding - no `contextGaps` field anywhere - plus the research's `ready` flag in `DEEP_REPLY_SCHEMA`, `DEEP_OUTPUT_SCHEMA`, `DeepReview` and `parseDeepReview`.
- D6 (deep prompt version): both sides had bumped to `deep-v4` for different texts.
  The merged text is new, so `DEEP_PROMPT_VERSION = "deep-v5"` with its hash recorded in `deepPrompt.test.ts`.
  All three released hashes (`deep-v2`, `deep-v3`, `deep-v4`) keep main's recorded values.
- D7 (assumptions cap): parser keeps main's unbounded assumption list (the #91 folding makes one list carry both assumed and missing information), prompt still instructs at most 5.
  The research's `MAX_ASSUMPTIONS`/`MAX_GAPS` constants are dropped with the field.
- D8 (panel test stub): the stub keys the deep branch on `no prose`, a marker unique to the deep system prompt.
  The old `assumptions` marker broke because the landed v3h quick rubric mentions assumptions in a few-shot example.
- D9 (quick rubric wording): where main and research reworded the same `QUICK_SYSTEM` opening lines, the research's v3h wording wins (`prompt specifications`, `lowers target`, `0-20` scale line), because the landed rubric body is the research's five-axis text.
- D10 (harness signature fix): six research-harness call sites moved to the merged three-arg `buildReviewRequest(prompt, model, ctx)`.
  `scripts/` stays outside the main tsconfig (the repo's established pattern); its pre-existing type looseness (implicit any, async `fileExists` stubs, `contextGaps` reads in the older five-axis script) is recorded as a residual item, not refactored now, so new measurements stay comparable with the recorded baselines.
- D11 (end-state reply shape, Q2): the product quick lane adopts the layered v3h reply (3 tops, 6 details, attribute labels); target and scope retire as top axes; the five-axis flat sum retires when the weighted formula lands.
- D12 (grounds, Q1): the three grounds (functional, target grounding, footprint closure) are the confirmed starting middle structure; Phase E extends or edits them from the literature and the prompt-engineering packet.
- D13 (quick notes tier, Q4): notes stay rule-side (free, instant, deterministic); the lexicon becomes the literature-derived ambiguous-noun list; model-side synonym detection is a separate requirement inside the enum judging.
- D14 (rewriter scope, Q5 and Q8): one single responsibility - improve from the clarifications gathered so far plus prompt-engineering knowledge; light labeled sections (Context:, Change:, Success criterions:); [placeholders] fully ablated; omit, never invent; clarification stays the deep lane's job.
- D15 (adopted concepts, Q7, Q12, Q13): rewriter C1-C4, quick K1-K3, deep D1-D4, each operator counterchecked; they enter the requests as short explicit lines.
- D16 (display and gates, Q9): the panel shows the three tops with the weighted 0-100 total; level thresholds stay 80/55; `scoreThreshold` stays 65; the five-axis checklist display is replaced (this is the requirement-2 UI change; requirement 1 stays UI-free).
- D17 (latency, Q10): the accepted budget is the measured 2.5x median; latency becomes a pre-registered Phase G guardrail metric.
- D18 (test seams, Q11): five red/green seams confirmed: quickPrompt prompt seam, reply parser plus cross-check suite, gate weighted-formula seam, notes lexicon corpus, deep lane prompt and score-input seam.
  Integration and e2e predicates stay out of the red/green loop.
- D19 (Phase E sources, Q5): the prompt-engineering skill packet is a first-class attribute source beside the literature corpus; concepts for the quick and deep requests come from that packet and from critical-thinking-logical-reasoning.
- D20 (glossary timing): `CONTEXT.md` vocabulary updates land with the implementation tickets in Phase F; until then the feature-description file is the single source of the new vocabulary.
- D21 (weighted-total arithmetic): total = round-half-up((context + 2 x changeReq + successCriterions) x 1.25), exactly 25/50/25 on 0-100; tops stay 0-20 step-of-5 so the cross-check compares step-granular integers; only the total carries the finer weighted granularity.
  Level thresholds 80/55 and the send-gate `scoreThreshold` 65 apply to the total unchanged.
- D22 (publishing location): the spec, tickets and assertions are published as repository files (the `.scratch/spec-92` local-tracker pattern), not as GitHub issues; the cascade worktree is the integration unit.
- D23 (impact-map file layout): one file, five self-contained maps, ordered as the ticket lists the change requirements; the instruction-document data copying rides maps R4 and R5.
- D24 (example-domain discipline): all regenerated few-shot examples come from a domain disjoint from this repository and from the evaluation fixtures; the contamination audit verifies no normalized-text match survives against the fixture set, the review corpus, the deep captures and the sibling example sets.
- D25 (proof-top enum): the cross-check enum for the successCriterions top is the three existing proof countables; the four candidate proof attributes are synonym expressions inside those three enums, not new leaves, so no validated proof truth changes.
- D26 (band re-derivation): the count-to-band tables re-derive rule-first over the extended leaf classes; conditional attributes follow the stated-only rule; every leaf is a presence check and never counts per item.
- D27 (notes mechanism): a lexicon entry yields a note only when the shadowed attribute is absent, judged with the rule tier's existing signals; the subjective-adjective list stays as its own number-guarded note kind beside the lexicon.
- D28 (coupling watch-list): the nine collected pairs stay separate in this cascade and become a covariance check in the Phase G measurement plan.
- D29 (send-gate wiring): the product send path calls `SessionService.prepare`, the LLD target.
  The quick lane's refresh function is the panel's `performReview("quick")`, so one path scores, persists and displays.
  The gate keeps its fail-soft rule: a failed or absent refresh confirms on local warnings and never blocks the send.
- D30 (walkthrough fake identity): the e2e fake classifies a deep request by the `<manifest>` context block, not by prompt wording.
  The walkthrough counts distinct question ids because an answer appends an event to the question's stream.
- D31 (fixtures v1.1): every integration state is a complete sentence with terminal punctuation; `--check-fixtures` enforces the rule before any suite.
- D32 (prompt v5): the quick prompt frames short imperative one-liners as complete drafts at both the top framing paragraph and the injection guard.
  The rubric bands, labels and examples are unchanged; the version bumps from v4 to v5; live verification is pending restored CLI credit.
- D33 (benchmark design): each prompt variant is parsed with its own reply contract; warm-up and health probes stay outside the timed section; validity is explicit and valid-median latency drives the cross-prompt comparison and guardrail.
- D34 (outcome-label protocol): footprint-closure arbitration uses a 30-draft paired set, the three outcome labels, paired McNemar testing and a pre-registered re-anchoring rule.
  Task sandbox selection is owner decision OD-1; execution awaits OD-1 and restored CLI credit.
- D35 (QA session accounting, owner 2026-12-22): the QA residuals session and its outcome-label arbitration are accounted as passed.
  The deep reviewer asks technical implementation details; requirements it cannot know from the material are out of scope and would be fabricated.
  The deep-enhance hidden-test recovery came from ticket facts supplied in the answers, effectively a workspace artifact, not from question targeting.
  The quick review lane is being improved in parallel by another agent.
  Residual defects and open-issue capture are mapped in `docs/reviews/qa-experiments-overview-issue-map.md`.
- D36 (prompt v6, 2026-12-22): the quick prompt strengthens the reviewer role and specification-assessment context, superseding D32's repeated imperative-sentence clauses before any live v5 run.
  The opening role paragraph states that the draft is the object of review, not a task, and defines assessment as what the draft specifies and leaves unstated.
  The framing paragraph reads the draft as requirements for the implementer, adds that a named product area, surface or capability counts as its leaf even when vague, states that a short or one-line draft is complete, and drops the imperative example sentences.
  The injection guard states that the tagged text is material to assess, and the style line drops the special-case command clause.
  The rubric bands, labels and examples are unchanged; `QUICK_PROMPT_VERSION` moves from v5 to v6; live verification uses the pre-registered thresholds in `docs/plans/prompt-eval-qa-measurement-plan.md`.
  Live standing probes ran on 2026-12-22: the fixture check, proof probe and v3h it1 probe pass; the product panel probe reports all-zero 6/15, so standing gate 3 fails and R1 stops the t0, trajectory and quick-benchmark runs.
  Gate record: `docs/measurements/prompt-eval-qa-2026-12-22/standing-gates.md`.

## Step 0 record

- Branch: `feat/prompt-eval-cascade` off main `95d754f`, in worktree `/Users/diekgbbtt/.local/share/opencode/worktree/5a1ad7/feat/prompt-eval-cascade`.
- Landing commit: `1eec3e8` (75 files changed).
- Gates at commit time: `npm run typecheck` green, `npm test` 994/994 green across 47 files, `npm run build` green.
- Snapshot discipline: only `core/test/__snapshots__/deepPrompt.test.ts.snap` was regenerated deliberately, with the diff eyeballed as exactly the intended merge (five-part checklist in, four-axis rubric block out, `ready` in, `contextGaps` out).
- Appendix C inventory: all expected core artifacts are present in the commit, plus `docs/measurements/five-axis-2026-12-07` which the comparison surfaced.
- Known carry-over defects from the research close (Appendix B list) remain open and are Phase G re-measurement items.

## Phase A record

Classification (exit artifact):
- Profile: global feature cascade, not a narrow local fix.
  It spans `QUICK_SYSTEM`, the reply schema, `parseDimensions` cross-check, the gate weights, the deep lane, the rewriter template, the quick notes, `RUBRIC_VERSION` and the eval harness.
- Routing: Phase A2 ran before Phase B.
- Intake operator questions: none needed; no workflow or macro ambiguity blocks Phase B.

## Phase A2 record (diagnosis)

Method: `/Users/diekgbbtt/.agents/skills/diagnosing-bugs/SKILL.md`, applied to a model-behavior pathology, so the tight loop is the standing research harness, not a unit test.

Loop (Phase 1-2 of the skill):
- Deterministic red: `node <tmp>/debug-v3h-collapse.mjs replay` reproduces the recorded edit-vague it1 all-zero symptom from `docs/measurements/grader-pathology-2026-12-09/out-v3h.json` without an LLM.
- Live red/green-capable: `probe --text it1 --runs 3` reports all-zero 0/3, `probe --text guessed --runs 2` reports successCriterions 20.
  Both standing regression gates hold on the landed branch.
- The probe first exposed a real landing incoherence: the research harness still called the pre-#113 four-arg `buildReviewRequest(prompt, mode, model, ctx)`.
  The merged signature is `(prompt, model, ctx)`, and the guard rejected model "quick".
  tsconfig does not include `scripts/`, so the unit gates could not catch it.
  Fixed all six call sites in `scripts/grader-pathology/quick-review.ts`, `scripts/eval-five-axis.ts`, `scripts/debug-v3h-collapse.ts`, `scripts/eval-grader-pathology.ts`.
  Recorded as D10 below.

Diagnosed root cause (Phase 3 evidence, from the persisted reports and the live probes):
1. L1 confirmed - the ticket's captured root cause stands.
  The grader-side deficit decomposes onto countable anchors (scope -45, proof -25 of a -130 total; scope plus proof carry 54 percent), and the literature grounding re-attributes compression to anchor-truth under-determination, not to a documented judge pathology (grader-pathology-results.md lines 179-195, five-axis-literature-grounding.md lines 75-79).
  REC-A4 independently documents systematic context under-scoring by LLMs.
  The rubric already states a counting rule ("count the attributes named in its anchors") but nothing enforces it, and the recorded phantom proof credit is exactly a counting-rule violation.
  The ticket's mechanism (emit attribute labels, cross-check the integer against the count) is the direct structural fix.
2. L2 confirmed in code - `core/src/patterns.ts` yields quick notes from literal word classes (`VAGUE_VERBS` includes change, update, improve; `BROAD`, `SUBJECTIVE`).
  This is the rigid-literal mechanism the quick notes requirement replaces.
3. L3 confirmed in code - the deep prompt's process checks the five parts uniformly, has no relevance discrimination and no lowest-weighted-axis targeting.
  The `ready` flag exists but nothing consumes the quick score.

No contradiction with the captured root cause, so no re-route.
Phases 5-6 of the skill (regression test at a seam) belong to Phase F, where seams are agreed with the operator.

## Phase B record (grounding and clarification)

Grounding:
- Read `docs/ARCHITECTURE.md`, `docs/LLD.md`, `docs/USAGE.md`, `docs/observability.md`, `CONTEXT.md`, `CONTRIBUTING.md`, and the six `docs/adr/` records.
- Read the mechanism in code: `review.ts` (`QUICK_SYSTEM`, `IMPROVE_SYSTEM`, both request builders), `schema.ts` (`parseDimensions`, `parseScore`, both parsers), `gate.ts` (freshness on `RUBRIC_VERSION`, `GatePolicy`, `SessionService`), `quick.ts`, the deep lane (`deepPrompt.ts`, `deepFeedback.ts`, `deepView.ts`), `patterns.ts`, `questions.ts`, `groundedOptions.ts`, `context.ts`, `observability.ts`, and the panel flow.
- Read the research state: the v3h ontology, plan, frozen decisions, comparison results through fix cycle 2, the grader-pathology root-cause attribution, and the harness `v3h.ts` prompt with its middle-first contract.
- Note: `docs/observability.md` describes an OpenTelemetry JSONL debug trace; the mission's langfuse wiring is reconciled in Phase F through the langfuse skill and the `LlmTrace` seam.

Skills:
- `grill-with-docs` ran `grilling` with `domain-modeling`; `ask-questions-if-underspecified` shaped the rounds.
- `langgraph-docs` read: the review lanes are single-prompt elicited-reasoning calls, not graph orchestrations; adopting LangGraph would break the established pattern, so it is recorded, not adopted.
- `writing-for-agents` disciplined the persisted feature descriptions.

Interview (3 rounds, 13 questions, macro and workflow only):
- Round 1: three grounds (Q1), end-state reply shape (Q2), quick notes tier (Q4), rewrite template (Q5), measurement budget (Q6).
- Round 2: rewriter concepts C1-C4 (Q7), unknowns after ablation (Q8), display and gates (Q9), latency budget (Q10), test seams (Q11).
- Round 3: quick concepts K1-K3 (Q12), deep concepts D1-D4 (Q13).
- All grey points cleared; the operator confirmed the shared understanding.
- No question was deferred silently: the grounds question and the display/gate and latency decisions the v3h report had left pending are now owner-confirmed.

Exit artifact: `docs/plans/prompt-eval-cascade-features.md` (the four feature descriptions and the spec vocabulary).

## Phase C record (spec policy)

Routing: global feature cascade, so a full new spec per `to-spec` (no interview; it synthesizes Phase B).
Published following the repository's established local pattern (as `.scratch/spec-92/` does): no GitHub issues were opened.

- Spec: `docs/plans/prompt-eval-cascade-spec.md` (problem, solution, 25 user stories, implementation decisions, testing decisions, out of scope, falsification and sign-off notes).
- Tickets: `.scratch/prompt-eval-cascade/issues/01-08`, tracer-bullet slices with blocking edges, approved by the operator (Q-breakdown round).
  Ticket 01 is the expand half of an expand-contract pair; the flat contract retires in ticket 02.
- Assertions: `.scratch/prompt-eval-cascade/assertions.md`, C1-C10 contract predicates and E1-E4 walkthrough predicates, approved by the operator.
  The live edge in every walkthrough is the fake CLI standing in for the real claude CLI; no operator bootstrap data is needed.
  Mechanisation happens at the integration and e2e tiers only (Phase F and H), never in the red/green loop.
- Owner sign-off gate: recorded in the spec's Further Notes; the falsification measurement and the sign-off happen before the merge (Phase G and H).

## Phase D record (impact maps)

Five maps persisted in `docs/plans/prompt-eval-cascade-impact-maps.md`, one per change requirement, built sequentially with the map-dependencies method.
The component list was re-verified against the tree first: every mission-listed component exists, and `analyze.ts` was added as the notes mechanism's real consumer of `patterns.ts`.
Each map records edges with direction, strength and evidence, cycles, the critical path, independent branches, the stale legacy to retire, and the few-shot example regeneration.
The contamination audit (audit-data-contamination) applies one matching key (normalized draft text) across the three regenerated example sets against the harness fixtures, the review corpus, the deep captures and each other; the known catalog-vague match and the deep prompt's task-catalog example are the matches to eliminate.

## Phase E record (attribute collection from literature)

Exactly one subagent ran the collection (session `ses_d9e4b0c70ffeYafUYEvcY1xgB3`).
Two earlier dispatches failed on infrastructure: the default model was unavailable, and the second hit the opencode-go weekly usage limit; the third ran on the `opencode` free provider and completed.
The subagent grepped 26 part identifiers across the gathered documents, read the ten mandatory source groups fully (corpus, ontologies, quality scale, grounding, harness v3h prompt, the cascade design files, `patterns.ts` and `analyze.ts`, the whole prompt-engineering packet, the critical-thinking skill, the frozen plans), fetched eight record URLs, and then stopped.

Output: `docs/research/cascade-attribute-collection.md`.
- 37 leaf attributes across the six details (6, 5, 6, 9, 5, 6), each grounded in a REC-id, a packet file, or an existing v3h leaf, each with its ambiguous counterpart.
- Grounds verdict: functional EXTEND (five obligation labels satisfy it), target grounding KEEP (two added conditional attributes raise the detail band only), footprint closure EXTEND (five labels satisfy it).
- nonFunctional stays stated-only with nine kinds.
- 59 ambiguous-noun entries (35 contiguous chunks) in five groups, with full word-level subsumption of PRONOUNS and BROAD, noun-form subsumption of VAGUE_VERBS and the defect nouns, and the deliberately dropped entries with reasons.
- KILL verdict: NOT FIRED.
- Honest corrections recorded by the collector: the label emission is backed by REC-A9 and REC-B5, not REC-E5; the lexicon's ambiguity groups need a full-text check of REC-D3.

Assessment of the consequent spec changes (confident, no operator question needed): four changes, amended into the spec's Amendment section.
The collector's three cautions route to the measurement plan: the granularity risk makes the reject-rate measurement the deciding test; the count-distortion risk is handled by presence-only attributes and the conditional rule; the lexicon selectivity risk is handled by the match-plus-absence reading rule.
The nine-pair coupling watch-list becomes a Phase G covariance check; no merges in this cascade.

Exit artifact: the persisted enums and lexicon, and the amended spec.

## Phase F record (implementation, tdd)

All eight cascade tickets landed green in the worktree, one commit each, red before green at the five confirmed seams.
The expand-contract pair: ticket 01 expanded the layered contract beside the flat one; ticket 02 migrated the product and retired the flat contract (parser, schema, types, the five-axis eval instrument).
The integration and e2e predicates mechanised per tier: C1-C10 as unit-tier tests at the parser and gate seams (the contract tier), E1-E4 as the walkthroughs for the Phase H e2e run.
Observability: the trace seam records accepted, flagged and rejected replies with the offending top and both integers; the langfuse destination is operator configuration on that seam.
The review stage ran the two-axis code review in parallel subagents; both reports' findings were resolved in commit `d3d491c` and recorded as the spec's review-stage amendment.

Gates at the close of Phase F: typecheck green, 1006 unit tests green across 49 files, build green.
The rubric versions: RUBRIC_VERSION v3, QUICK_PROMPT_VERSION v4, deep-v7, IMPROVE_PROMPT_VERSION v3.

Exit artifact: every cascade ticket green in the worktree.

## Phase G record (measurement)

The measurement plan pre-registered thresholds and refutation conditions before any run (docs/plans/prompt-eval-cascade-measurement-plan.md).
Execution order as planned: bundles rebuilt and marker-verified; the standing regression gates held (collapse 0/3 all-zero, proof successCriterions 20); the deep capture re-taken on deep-v7 with the prior capture backed up; the t0 suite (45 runs), the trajectory suite (90 runs) and the quick benchmark.

Results (docs/reviews/prompt-eval-cascade-results.md):
- The falsification gate: 2 cross-check rejections in 135 scored runs, reject rate 0.015 - the ship zone (at most 0.05). Both rejections are the verifier catching real integer-versus-labels disagreements.
- t0 correctness: context 1.00, changeReq 1.00, successCriterions 0.87 - at or above every v2 counterpart; below the v3hfix2 proof reference with both misses on mid drafts.
- The attribute-accuracy proxy metric activates: mean drift 0.23-1.59 per top, within-one-step at or above 0.99.
- The flag tier audits 50 of 135 valid runs (37 percent), concentrated on the two judgment anchors.
- Trajectories: saturation 0.89 (6 of 8 saturate exactly), stagnation about 0.17 plateau-adjusted, the delegation pair clean, 0 level drops; inversion 0.056 and integrity 0.069 miss their bars marginally, and all four events decompose into the known clause-fragment fixture artifact and the bimodal frame error on two short imperative drafts.
- Latency guardrail: 11.7-12.2 s median against 20 s. The quick benchmark's cross-prompt comparison is invalid this cycle (the baseline variant's reply shape); disclosed.

Falsification gate verdict: ship zone - proceed to Phase H with the owner sign-off request.
Residual items carried: sentence-granular fixture integration, the bimodal collapse on imperative one-liners, the outcome-label re-anchoring (ticket #33 linkage), the benchmark's cross-prompt design.

## Phase H record (land, e2e, green light)

Owner sign-off: obtained before the merge, on the superseded no-rationale decision and RUBRIC_VERSION v3.
The cascade branch merged into `main` with `--no-ff` at `f9a279d` (2026-12-10).
Main after the merge: typecheck green, 1006 unit tests green across 49 files, build green.

The send gate now runs through `SessionService.prepare`, the LLD target.
With `gateSending` on, a stale score refreshes through the quick lane inside the 8 s deadline.
The refresh function is the panel's `performReview("quick")`, so one path scores, persists and displays.
A failed or absent refresh confirms on the local warnings alone and never blocks the send.
`SessionService` and `isFreshScore` are generic over the score contract, so the layered report passes without a cast.
`docs/USAGE.md` states the refresh and the fail-soft rule.

E2E (2026-12-11): 25 of 25 tests pass against the rebuilt stack (commit `b3d4050`).
- E2/E14/E15/E17/E18/E19: the fake CLI's rewrite reply escapes its newlines, so the generated script parses.
- E17/E19: the stored rewrite assertion follows the placeholder-free labeled sections.
- W-cascade: the fake classifies a deep request by the `<manifest>` user block, so it does not depend on prompt wording; the first deep round reads the missing state file safely.
- W-cascade: question counts use distinct ids because an answer appends an event to the question's stream.
- W-cascade asserts the weighted score displays and persists, the deep request carries the fresh quick score and the Q&A, the settled question is never re-asked, and the rewrite carries no placeholder.

Residual items carried to the next cycle, as named in the results doc:
- sentence-granular fixture integration;
- the bimodal collapse on imperative one-liners;
- outcome-label re-anchoring of footprint closure (ticket #33 linkage);
- the benchmark's cross-prompt latency design;
- the measurement plan's truth re-derivation under the extended grounds (disclosed).

Operator final green light: obtained on 2026-12-11.
Exit artifact: the green light closes Phase H and the cascade.

## QA residuals session (2026-12-22)

Plan: `docs/plans/prompt-eval-qa-measurement-plan.md`.
Outcome-label protocol: `docs/plans/qa-outcome-label-arbitration.md`.
Report: `docs/reviews/prompt-eval-qa-residuals.md`.

Completed deterministically:
- Fixtures v1.1: 9 clause-fragment integration states fixed across 5 trajectories; `--check-fixtures` validates complete sentences and exact convergence (8 trajectories, 29 states).
- Quick prompt v6: role-first specification assessment framing; the draft is the object of review, not a task; a named product area, surface or capability counts as its leaf even when vague; only an empty draft has zero dimensions; imperative-sentence clauses removed; snapshot and seam test updated; probe panel covers five weak imperative drafts through the layered parser.
- Prompt v6 live standing probes (2026-12-22): fixture check, v3h it1 probe (all-zero 0/3) and proof probe (`successCriterions` 20 on both runs) pass; the product panel probe fails at all-zero 6/15.
  Pre-registered stop rule R1 stops the prompt v6 run, so the t0 suite, trajectory suite and quick benchmark were not executed.
  Gate record: `docs/measurements/prompt-eval-qa-2026-12-22/standing-gates.md`.
- Quick benchmark redesigned: each prompt variant parsed with its own contract; warm-up and health probe outside the timed section; validity reported; valid-median latency drives the cross-prompt comparison and the guardrail; fake-CLI pipeline verified.
- Outcome-label arbitration for footprint closure pre-registered: 30-draft paired set, labels, paired McNemar analysis and re-anchoring rule; no truth changed.
- Eval script `rubricVersion` for the product trajectory output corrected to v3.

- Outcome-label sensitivity pilot (2026-12-22):
  - The amended study-kit pilot ran 8 matched pairs (16 drafts, tasks A and B), one run per draft, and 48 quick-lane calls.
  - All 16 agent runs scored 4 of 4 open details `MET`; full 8/8 and paired 8/8 `succeeded-first-send`; no discordant pairs; exact McNemar p = 1.000.
  - The oracle hit a ceiling, so the pilot is inconclusive for footprint closure; the quick lane raised `changeReq` from 15 to 20 in 6 of 8 pairs, but not for the named-consequence clause.
  - The re-anchoring rule does not fire; truth 20 stays unchanged; the design must iterate on a sensitive outcome oracle before scaling.
  - Report: `docs/reviews/qa-outcome-label-pilot-results.md`.
  - Owner accounting: the outcome-label QA session is passed.

Deep-review and enhancement check (2026-12-22):
- Local deep-v7 review, recorded answers and improve v3 ran on two less specific study-kit starting drafts (A1 two-character threshold omitted from task A; B2 changed-fields-only omitted from task B).
- The deep review asked 3 technical implementation questions per draft and did not ask about the omitted requirements; this is expected and in scope, because the deep reviewer cannot know unknowable requirements and would fabricate them.
- The answers supplied the ticket facts, effectively a workspace artifact; the enhanced prompts recovered the missing requirements and passed all hidden tests (starting drafts 3/4 each).
- The shipped quick lane returned the same median score 88 on all four drafts; quick review is being improved in parallel by another agent.
- Artifacts: `docs/measurements/qa-deep-enhance-2026-12-22/`.

Deterministic gates at session close: typecheck green, 1007 unit tests green across 49 files, build green, e2e 25 of 25 pass, fixture check green.
QA residuals session accounted as passed by the owner on 2026-12-22. Prompt v6 standing probes executed; the product panel gate is red and the remaining prompt v6 suites are stopped under R1.
Residual defects and open-issue capture: `docs/reviews/qa-experiments-overview-issue-map.md`.

## Decisions (append-only, continued)

- D31 (rule-tier alignment, 2026-12-23): the deterministic rule tier adopts the layered rubric; the four-dimension rule tier (Target, Action, Scope, Done) retires (ADR 0005; spec amendment).
  The rule tier keeps its free, instant, no-model-call contract, and the quick notes align to the layered rubric.
  This follows the failed draft-map embedding and TypeSafe labeller gates (`docs/measurements/draft-map-mvp-2026-12-22/results.md`, `docs/measurements/draft-map-typesafe-2026-12-23/results.md`); the prototypes stay out of production.
- D32 (TypeSafe calibration, 2026-12-23): per-leaf calibration on the synthetic learned-tier subset and the 47-question applicability variant both failed the quick score gate (75.56% and 68.89% top-pair accuracy against the 95.56% baseline).
  The TypeSafe draft-map path is killed as a production candidate; the deterministic rule-tier alignment remains the accepted approach.
  Report: `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md`.
- D33 (TypeSafe reconciled gate, 2026-12-23): after fixing the gold label, reconciling vague-draft and truth-band standards, using the primary validated 11-case pool and matching baseline aggregation with median-of-3 live repeats, fixed-0.7 40-question passes the primary gate (31 / 33 top-pair tie, weighted MAE 8.91 against 9.82).
  It still fails the self-derived vague pool (9 / 12 against 12 / 12) and the all-15 pool (40 / 45 against 43 / 45); calibrated-40 and calibrated-47 fail the primary gate at 26 / 33.
  The deterministic rule-tier alignment remains the accepted approach; no TypeSafe variant is wired into production.
  Report: `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md`.
