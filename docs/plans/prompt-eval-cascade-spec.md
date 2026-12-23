# Spec: the prompt evaluation cascade

Source of the design: the Phase B grilling interview, recorded in `docs/plans/prompt-eval-cascade-plan.md` and described in `docs/plans/prompt-eval-cascade-features.md`.
Vocabulary follows `CONTEXT.md` and the vocabulary section of the feature file.
This spec supersedes the part of the earlier no-rationale decision recorded in `docs/reviews/five-axis-eval.md`: the model now emits attribute labels, not justifications (REC-E5 backs the per-axis emission).

## Problem Statement

The user drafts a prompt for a coding agent and reads Preflight's feedback.
The quick review's score drifts from the rubric's own counting rule: it grants phantom credit on the success-criterions axis, stalls on the scope material, and punishes delegation, so the send gate stays unreachable for drafts that are already clear.
The deep review asks about details that do not apply to the change and re-asks what the user already answered, and its coaching rarely reaches the data-structures and algorithms level where the real work lives.
The improved prompt re-asks for unknown details through [placeholders], duplicating the deep review's clarification job in a lane that should only improve.
The rule-tier notes fire on a rigid list of vague words, so a draft using a synonym of those words escapes a note it deserves, and a precise draft containing one of the words earns a note it does not.

## Solution

The quick review grades on a layered model: it counts leaf attributes per rubric detail, bands the details, bands the three tops over the subtree unions, and verifies its own integers against its counts before replying.
The parser cross-checks every top against its count-derived band and rejects or flags a reply that is more than one step off.
The collective score weights the tops 25/50/25 on a 0-100 scale, so change requirement material that gathers more attributes carries half the weight instead of dominating a flat sum.
The deep review adopts the same model as its checklist, targets the lowest-weighted top, discriminates irrelevant details, never re-asks what answers and documents settle, and coaches from the data-structures and algorithms level down.
The rewrite improves the prompt from the clarifications gathered so far and the model's prompt-engineering knowledge, in light labeled sections, with no [placeholders] and no invented facts.
The rule-tier notes read an exhaustive, literature-derived ambiguous-noun lexicon instead of a hand-picked vague-word list.
The rule tier adopts the same layered rubric and keeps its free, instant, no-model-call contract.

## User Stories

1. As a user drafting a prompt, I want the quick score to count the attributes my draft states, so that a clear draft reaches the send gate instead of saturating below it.
2. As a user drafting a prompt, I want each score to trace to countable attributes, so that I can see why a dimension moved and which detail to specify next.
3. As a user drafting a prompt, I want the score to reward a settled or delegated decision, so that handing choices to the implementer is scored as closure rather than punished as vagueness.
4. As a user whose draft names a test as part of the work, I want that named test to count as a success criterion, so that instruction-phrased tests earn their credit.
5. As a user whose short mid-step draft reads like an instruction, I want the reviewer to grade it as a draft, so that it never collapses to zero while I iterate.
6. As a user reading the panel, I want the three top scores and the weighted total, so that the display matches what the gate consumes.
7. As a user reading the panel, I want the same level thresholds as today, so that my intuition about clear, needs-work and vague scores keeps working.
8. As a user requesting a deep review, I want it to target the weakest top first, so that the coaching attacks the highest-impact gap instead of a random one.
9. As a user requesting a deep review, I want it to skip what my recorded answers already settle, so that the review never re-asks an answered question.
10. As a user requesting a deep review, I want it to skip details that do not apply to my change, so that a form-field behaviour change never earns a non-functional-requirement question.
11. As a user requesting a deep review, I want questions and suggestions that copy relevant facts from my project documents, so that the feedback cites my own material instead of generic advice.
12. As a user requesting a deep review, I want suggestions that start at the data-structures and algorithms level, so that the coaching describes the real engineering work.
13. As a user requesting a deep review, I want issues, assumptions and suggestions separated, so that I can tell the draft's facts from the reviewer's interpretations and its recommendations.
14. As a user requesting a rewrite, I want the improved prompt built from my recorded answers, so that answered details land in the rewrite instead of returning as questions.
15. As a user requesting a rewrite, I want no [placeholders], so that the rewrite is a prompt I can send, and clarification stays with the deep review.
16. As a user requesting a rewrite, I want the rewrite to omit what nobody can know, so that it never invents a file, a number or a behaviour.
17. As a user requesting a rewrite, I want labeled sections for context, change and success criterions, so that the rewrite is structured and I can check each part.
18. As a user with project documents configured for concatenation, I want the rewrite to carry relevant document data into the fitting sections, so that my own documentation strengthens the prompt.
19. As a user typing, I want the instant rule notes to catch ambiguity expressed with any of many ambiguous nouns, not just a fixed word list, so that a draft using different wording still gets the note.
20. As a user typing, I want the notes to stay instant and free, so that the fast tier stays a no-model-call tier.
21. As a user sending a draft, I want the gate to consume a fresh weighted score keyed to the rubric version, so that a stale score from an older rubric never gates a send.
22. As an evaluator, I want every grader call, rejection and cross-check outcome traced, so that I can audit the evaluation system's behaviour.
23. As an evaluator, I want the cross-check reject rate measured on the existing test cases before shipping, so that a cross-check that rejects too many valid replies is caught before it reaches users.
24. As an evaluator, I want the attribute-accuracy proxy metric available, so that I can measure how well the emitted labels agree with the model's own integers.
25. As a maintainer, I want the rubric text, the attribute lists and the few-shot examples under prompt tests with version pins, so that any text change without a version bump fails the suite.

## Implementation Decisions

Layered reply contract (from the v3h harness prototype, decision-rich shape only):

```
{"dimensions":{"context":0-20,"changeReq":0-20,"successCriterions":0-20},
 "detail":{"systemContext":0-20,"taskContext":0-20,"functional":0-20,"nonFunctional":0-20,"target":0-20,"consequents":0-20},
 "attributes":{"systemContext":[...],"taskContext":[...],"functional":[...],"nonFunctional":[...],"target":[...],"consequents":[...]},
 "confidence":0-1,
 "issues":[...],"questions":[...]}
```

1. The quick system prompt is rewritten around the layered model: six detail checklists with their leaf attribute enums, the union banding rules, the three grounds of changeReq, the 25/50/25 weighted total, and the count-band-verify flow with the concepts K1, K2, K3.
2. Each detail owns a static array of leaf attribute labels in code, rendered into the prompt; the lists start from the current countable kinds and are extended or edited by the attribute collection from the literature and the prompt-engineering packet.
3. The reply adds one additive field: the per-detail attribute labels the reviewer judged present, synonyms included.
4. The parser validates every top and detail integer (0-20, steps of 5, all present) and cross-checks each top against its count-derived band; more than one step off is rejected or flagged, and a rejected reply yields no score.
5. The weighted collective score is computed in the score path from the tops: total = round-half-up((context + 2 x changeReq + successCriterions) x 1.25), which is exactly the 25/50/25 weighting on a 0-100 scale (each top contributes at most 25, 50 and 25 respectively).
The tops themselves stay on the 0-20 step-of-5 scale so the cross-check compares integers at step granularity; only the total carries the finer weighted granularity.
6. Level thresholds stay 80/55 on the weighted total; the send-gate threshold setting stays 65; freshness keys on the bumped `RUBRIC_VERSION`.
7. The panel displays the three tops and the weighted total, replacing the five-axis checklist display; requirement 1 of the ticket ships without UI change, this display change belongs to the formula ticket.
8. The deep system prompt adopts the detail checklists as a checklist, with the targeting chain (lowest weighted top, most impactful missing detail, settled ground first), the scope rules (context and success criterions only when completely missing, changeReq sub-attributes in turn, irrelevant details discriminated) and the concepts D1, D2, D3, D4.
9. The deep request gains the latest fresh quick score as an optional input; the deep prompt renders it when present; absence degrades gracefully.
10. The deep reply schema keeps its current fields, including the `ready` flag; the deep lane keeps its context assembly, persistence and grounding contracts.
11. The deep prompt and the rewrite request copy relevant data from concatenated instruction documents into suggestions, questions and the fitting rewrite sections.
12. The rewrite request is rewritten around one responsibility: improve from the recorded answers plus prompt-engineering knowledge, with the concepts C1, C2, C3, C4, the light labeled sections (Context:, Change:, Success criterions:), no [placeholders], and the omit-never-invent rule.
13. The rewrite examples are regenerated without placeholders and label-balanced; both agent system prompts get regenerated, label-balanced few-shot examples from a disjoint domain.
14. The rule-tier vague-word list is replaced by the ambiguous-noun lexicon: independently ambiguous nouns and contiguous ambiguous word chunks, derived by translating the collected concrete attribute nouns and by the ambiguous-prompt literature.
15. `RUBRIC_VERSION` bumps once for the layered rubric and the attribute enums; the deep prompt version and the rewrite prompt version bump for their texts.
16. Every grader call, cross-check rejection and cross-check flag lands on the trace seam, so the langfuse wiring in the extension records them.
17. The eval harness gains the layered profile with the attribute-label emission, the cross-check reject-rate measurement on the existing test cases, and the dormant attribute-accuracy proxy metric.

## Testing Decisions

What makes a good test here: it asserts external behavior at the confirmed seams, never internal steps; an expected value comes from the spec, never recomputed the way the code computes it.

Confirmed seams (operator-approved):
1. The quick prompt seam: the regenerated system prompt, its attribute enums and its label-balanced examples, pinned like the existing prompt-version hash tests.
2. The reply parser seam: valid layered replies, the one-step tolerance, rejection beyond one step, malformed and partial replies, and the additive label field.
3. The gate seam: the weighted formula on known tops, the threshold mapping, and freshness against the bumped `RUBRIC_VERSION`.
4. The notes corpus seam: prompts that should clarify and prompts that should pass under the ambiguous-noun lexicon, in the corpus format the rule tier already uses.
5. The deep lane seam: the checklist adoption in the pinned deep prompt, the score-input contract, and the targeting chain's prompt text.

Prior art: the existing prompt hash and snapshot tests for the agent prompts, the parser suites with malformed-input cases, the gate unit tests, and the rule corpus tests.
Integration and e2e predicates live in their own tier and never enter the red/green loop; the walkthrough predicates run against the dev-built stack in Phase H.

## Out of Scope

- The legacy hook tier: unchanged.
- The session context and manifest wiring: unchanged.
- The study log schema: unchanged.
- Outcome-label arbitration of the three risen changeReq truths (ticket #33 linkage): a separate follow-up.
- Latency optimization beyond the pre-registered guardrail measurement.
- Catalog and fixture redesign for the contamination carry-over items: measured as-is in Phase G, redesigned in a next cycle.
- The nonFunctional detail: stays conditional, stated-only; absence neither helps nor hurts.

## Further Notes

- The falsification gate: if the cross-check rejects too many valid replies on the existing test cases, the cascade stops for adjustment before shipping; the reject-rate measurement runs in Phase G before the owner sign-off.
- The owner sign-off on the superseded no-rationale decision and the bumped `RUBRIC_VERSION` happens before the merge.
- The three grounds and the leaf enum lists are data, editable without prompt-structure changes; the spec treats their first content as the Phase E collection output.
- The measurement plan pre-registers thresholds and refutation conditions before any run, per the standing discipline.

## Amendment: the Phase E consequent changes

The attribute collection (`docs/research/cascade-attribute-collection.md`) forces four changes to the decisions above, recorded per the amendment rule.
The KILL check did not fire; the three collector cautions are routed to the measurement plan.

1. The proof top's cross-check enum is the three existing proof countables (a named test or check command; an outcome-phrased statement; a conditional behaviour or boundary with its result).
The four candidate proof attributes the collector names are synonym expressions of those three countables, enumerated in the proof enum's synonym lists; they add no new leaf and change no validated proof truth.
2. The count-to-band tables re-derive rule-first over the extended leaf classes, because the v3h tables assumed two or three leaves per detail and the classes now hold five to nine.
Attributes the collector marks conditional keep the nonFunctional rule: count them when the draft states them, and let absence neither help nor hurt.
No attribute counts per item; every leaf is a presence check.
3. The quick notes mechanism becomes match plus absence: a lexicon entry yields a note only when the attribute it shadows is absent, using the signals the rule tier already has (path and identifier matches, a nearby number, a to-phrase, and outcome words).
The subjective-adjective list stays as its own number-guarded note kind beside the lexicon; the ticket replaces the ambiguous-word notes, not the other note kinds.
4. The truth re-derivation duty: extending grounds 1 and 3 changes which drafts reach the changeReq bands, so the three risen mid-case truths, the delegation pair and the taskContext top band re-derive under the extended classes before the Phase G measurement.
The coupling watch-list of nine pairs becomes a covariance check in the Phase G plan; no criterion merges in this cascade.

## Amendment: the review-stage decisions

The two-axis review (Standards and Spec) over the branch diff produced findings, resolved as follows.

1. The cross-check evaluates every top: a rejection anywhere rejects the whole reply, even when another top only flags.
2. The rewrite keeps an already-clear draft as it is, unlabeled: the labeled sections serve drafts that need restructuring, and an already complete draft stays verbatim.
This is recorded as a deliberate addition to the light-sections decision.
3. The strict verifier discards a rejected reply's issues and questions with its score: a reply whose integers disagree with its own labels is not trusted, and the panel shows no feedback from it.
4. The proof top's synonyms render in the quick prompt as bracketed expressions of the three countables; they add no leaf and change no band.
5. The conditional leaves render with a "(stated only; absence neither helps nor hurts)" marker; the conditional flag is a prompt-rendering and documentation attribute, not a scoring change.
6. The deep lane renders its detail checklists from the rubric module (one source, no second copy), copies relevant facts from the project documents, and takes the weakest top as the one whose score divided by its weight is lowest.
7. The flat rubric text and the placeholder mandate retire from the code and CLAUDE.md respectively.
8. The lexicon's absence signals must not match the entry's own phrase; the shared signal constants extract where identical.
9. The reject-rate metric counts accepted, flagged, cross-check-rejected and malformed runs.

## Amendment: the rule tier adopts the layered rubric

The throwaway draft-map prototypes failed their mock evaluation gates.
The embedding MVP failed on leaf recall and quick score accuracy (`docs/measurements/draft-map-mvp-2026-12-22/results.md`).
The TypeSafe MVP fixed leaf recall (86.05% micro recall, 75.51% precision) but failed the quick score accuracy gate (80.00% top-pair accuracy against the 95.56% baseline) through over-labelling in nonFunctional and target (`docs/measurements/draft-map-typesafe-2026-12-23/results.md`).
The prototypes stay out of production, and the next approach is to re-anchor the deterministic rule tier to the layered rubric.
This amendment replaces the Out of Scope bullet that kept the four rule-tier dimensions, extends implementation decision 14 beyond the ambiguous-word matching, and aligns Feature 3 of the feature descriptions.

1. The four-dimension rule tier (Target, Action, Scope, Done) retires.
The rule tier adopts the layered rubric (v3): three tops (context, changeReq, successCriterions), six details and the leaf attribute labels.
2. The rule tier keeps its free, instant, deterministic, no-model-call contract.
It shares the rubric vocabulary, count-derived bands and the 25/50/25 weighted collective score with the model rubric.
3. The quick notes align to the layered rubric: each note names the leaf attribute it shadows, and the ambiguous-noun lexicon, the subjective-adjective note kind and the absence signals stay rule-side.
4. The rules benchmark and the notes corpus test pin the rule-tier alignment before production wiring: the rule score uses the layered bands and weighted collective score, and each note names the leaf attribute it shadows.
5. The rejected four-dimension rule tier and the rejected draft-map labellers are recorded in ADR 0005.
