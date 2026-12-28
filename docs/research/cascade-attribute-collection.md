## Method

I grepped the docs, scripts, and core source trees for the 26 required identifiers, case-insensitive over text files.
The table below lists every carrier outside the measurement outputs.
The measurement outputs appear only as a count, because they carry almost every identifier.
A number in parentheses counts substring matches, so the row for functional also counts its hyphenated and ordinary uses.

| Identifier | Product code | Harness and data | Research documents | Cascade design documents | Other documents | Files outside measurements | Measurement files |
|---|---|---|---|---|---|---|---|
| systemContext | none | scripts/grader-pathology-v3h-truth.json (15), scripts/grader-pathology/v3h.ts (8) | docs/research/v3h-ontology.md (4), docs/reviews/v3h-comparison-results.md (2), docs/research/v3h-research-question.md (1) | docs/plans/prompt-eval-cascade-spec.md (2), docs/plans/prompt-eval-cascade-features.md (1) | none | 7 | 4 |
| taskContext | none | scripts/grader-pathology-v3h-truth.json (17), scripts/grader-pathology/v3h.ts (8), scripts/grader-pathology-fixtures.json (1) | docs/research/v3h-ontology.md (3), docs/research/v3h-research-question.md (2), docs/reviews/v3h-comparison-results.md (2), docs/research/five-axis-literature-corpus.md (1) | docs/plans/prompt-eval-cascade-features.md (2), docs/plans/prompt-eval-cascade-spec.md (2) | none | 9 | 4 |
| functional | none | scripts/grader-pathology-v3h-truth.json (34), scripts/grader-pathology/v3h.ts (17), scripts/grader-pathology-fixtures.json (3) | docs/research/v3h-ontology.md (7), docs/reviews/v3h-comparison-results.md (3), docs/research/v3h-plan.md (2), docs/research/v3h-research-question.md (2) | docs/plans/prompt-eval-cascade-spec.md (6), docs/prompts/next-ticket-cascade.md (4), docs/plans/prompt-eval-cascade-features.md (3), docs/plans/prompt-eval-cascade-plan.md (1) | none | 11 | 5 |
| nonFunctional | none | scripts/grader-pathology-v3h-truth.json (16), scripts/grader-pathology/v3h.ts (8) | docs/research/v3h-ontology.md (1), docs/research/v3h-plan.md (1), docs/research/v3h-research-question.md (1), docs/reviews/v3h-comparison-results.md (1) | docs/plans/prompt-eval-cascade-spec.md (3), docs/plans/prompt-eval-cascade-features.md (1), docs/prompts/next-ticket-cascade.md (1) | none | 9 | 4 |
| consequents | none | scripts/grader-pathology-v3h-truth.json (17), scripts/grader-pathology/v3h.ts (9), scripts/debug-v3h-collapse.ts (1) | docs/research/v3h-ontology.md (4), docs/research/five-axis-literature-corpus.md (1), docs/reviews/v3h-comparison-results.md (1) | docs/plans/prompt-eval-cascade-features.md (2), docs/plans/prompt-eval-cascade-spec.md (2) | none | 8 | 4 |
| footprint | none | scripts/grader-pathology-v3h-truth.json (10), scripts/grader-pathology-fixtures.json (5), scripts/grader-pathology/v3h.ts (5) | docs/reviews/v3h-comparison-results.md (4), docs/research/v3h-ontology.md (3), docs/research/five-axis-literature-corpus.md (1), docs/research/v3h-plan.md (1), docs/research/v3h-research-question.md (1) | docs/plans/prompt-eval-cascade-features.md (1), docs/plans/prompt-eval-cascade-plan.md (1), docs/prompts/next-ticket-cascade.md (1) | none | 11 | 5 |
| invariant | none | scripts/grader-pathology-v3h-truth.json (5), scripts/grader-pathology-fixtures.json (4), scripts/grader-pathology/v3h.ts (2) | 7 files; widest: docs/reviews/v3h-comparison-results.md (5), docs/research/five-axis-literature-corpus.md (3), docs/research/v3h-ontology.md (3) | docs/plans/prompt-eval-cascade-features.md (2) | docs/handoff/lane-1.md (2) | 12 | 8 |
| capability | core/src/schema.ts (4), core/src/claudeCli.ts (1), core/src/deepPrompt.ts (1) | scripts/five-axis-truth.json (12), scripts/grader-pathology/v3h.ts (6), scripts/grader-pathology-fixtures.json (4), scripts/grader-pathology-v3h-truth.json (3), scripts/five-axis-cases.jsonl (2) | docs/research/five-axis-literature-corpus.md (2), docs/research/v3h-ontology.md (2), docs/reviews/five-axis-axis-quality-scale.md (2), docs/research/v3h-plan.md (1), docs/reviews/pr-49-feedback.md (1) | none | docs/handoff/lane-1.md (5), docs/handoff/lane-2.md (2), docs/adr/0004-the-session-context-hides-absent-sources.md (1) | 16 | 26 |
| beneficiary | core/src/deepPrompt.ts (1) | scripts/five-axis-truth.json (4), scripts/grader-pathology-v3h-truth.json (2), scripts/five-axis-cases.jsonl (1), scripts/grader-pathology/v3h.ts (1) | docs/research/v3h-ontology.md (2), docs/research/v3h-plan.md (1) | none | none | 7 | 25 |
| contract | core/src/schema.ts (3), core/src/review.ts (2), core/src/context.ts (1), core/src/deepFeedback.ts (1), core/src/deepPrompt.ts (1), core/src/model.ts (1) | scripts/grader-pathology-fixtures.json (22), scripts/five-axis-truth.json (10), scripts/grader-pathology-v3h-truth.json (7), scripts/grader-pathology/v3h.ts (5), scripts/eval-five-axis.ts (1), scripts/five-axis-cases.jsonl (1) | 11 files; widest: docs/reviews/pr-49-feedback.md (9), docs/research/v3h-plan.md (4), docs/reviews/five-axis-experiment.md (3) | docs/plans/prompt-eval-cascade-impact-maps.md (10), docs/plans/prompt-eval-cascade-features.md (7), docs/plans/prompt-eval-cascade-plan.md (4), docs/plans/prompt-eval-cascade-spec.md (3) | 12 files; widest: docs/handoff/lane-1.md (47), docs/plans/pr-49-fixes.md (9), docs/handoff/lane-2.md (7) | 39 | 30 |
| surface | core/src/schema.ts (3), core/src/deepPrompt.ts (1), core/src/errors.ts (1), core/src/tasks.ts (1) | scripts/grader-pathology-fixtures.json (10), scripts/five-axis-truth.json (9), scripts/grader-pathology-v3h-truth.json (9), scripts/grader-pathology/v3h.ts (7), scripts/five-axis-cases.jsonl (1) | 8 files; widest: docs/research/v3h-ontology.md (4), docs/reviews/five-axis-axis-quality-scale.md (3), docs/reviews/five-axis-experiment.md (3) | docs/plans/prompt-eval-cascade-impact-maps.md (1), docs/plans/prompt-eval-cascade-plan.md (1), docs/prompts/next-ticket-cascade.md (1) | 7 files; widest: docs/handoff/lane-1.md (3), docs/plans/ticket-82-cli-not-found.md (3), docs/observability.md (2) | 27 | 31 |
| integration point | core/src/deepPrompt.ts (1), core/src/schema.ts (1) | scripts/five-axis-truth.json (3), scripts/grader-pathology/v3h.ts (2) | docs/research/v3h-ontology.md (2) | none | none | 5 | 16 |
| new-code bound | core/src/deepPrompt.ts (1), core/src/schema.ts (1) | scripts/five-axis-truth.json (3), scripts/grader-pathology/v3h.ts (2) | docs/research/v3h-ontology.md (2) | none | none | 5 | 15 |
| work order | none | scripts/grader-pathology-v3h-truth.json (5), scripts/grader-pathology-fixtures.json (4), scripts/grader-pathology/v3h.ts (2) | docs/research/v3h-ontology.md (2), docs/research/v3h-plan.md (1) | none | none | 5 | 5 |
| pipeline | core/src/schema.ts (2), core/src/deepPrompt.ts (1), core/src/patterns.ts (1) | scripts/five-axis-truth.json (11), scripts/five-axis-cases.jsonl (1) | docs/reviews/five-axis-experiment.md (3), docs/research/v3h-ontology.md (1), docs/research/v3h-research-question.md (1), docs/reviews/five-axis-eval.md (1) | none | docs/LLD.md (1), docs/observability.md (1) | 11 | 22 |
| successCriterions | core/src/review.ts (5), core/src/schema.ts (5), core/src/types.ts (2) | 8 files; widest: scripts/grader-pathology-fixtures.json (55), scripts/five-axis-truth.json (24), scripts/grader-pathology-v3h-truth.json (16) | 12 files; widest: docs/reviews/five-axis-eval.md (11), docs/reviews/five-axis-experiment.md (8), docs/reviews/grader-pathology-results.md (8) | docs/prompts/next-ticket-cascade.md (6), docs/plans/prompt-eval-cascade-features.md (2), docs/plans/prompt-eval-cascade-plan.md (2), docs/plans/prompt-eval-cascade-spec.md (2) | docs/ARCHITECTURE.md (1) | 28 | 33 |
| success criteria | core/src/analyze.ts (3), core/src/patterns.ts (1), core/src/types.ts (1) | scripts/five-axis-truth.json (1), scripts/grader-pathology-fixtures.json (1) | docs/research/five-axis-research-question.md (2), docs/reviews/five-axis-literature-grounding.md (1), docs/reviews/grader-pathology-results.md (1), docs/reviews/v3h-comparison-results.md (1) | docs/plans/prompt-eval-cascade-features.md (1) | docs/USAGE.md (1), docs/handoff/lane-1.md (1) | 12 | 19 |
| named test | core/src/schema.ts (2) | scripts/grader-pathology-v3h-truth.json (3), scripts/five-axis-truth.json (2), scripts/grader-pathology-fixtures.json (2), scripts/grader-pathology/v3h.ts (2) | docs/reviews/five-axis-experiment.md (2), docs/research/v3h-ontology.md (1), docs/reviews/five-axis-axis-quality-scale.md (1), docs/reviews/five-axis-eval.md (1), docs/reviews/v3h-comparison-results.md (1) | docs/plans/prompt-eval-cascade-spec.md (1) | none | 11 | 9 |
| check command | core/src/schema.ts (1) | scripts/grader-pathology-fixtures.json (3), scripts/grader-pathology-v3h-truth.json (1), scripts/grader-pathology/v3h.ts (1) | docs/research/v3h-ontology.md (1), docs/reviews/five-axis-experiment.md (1) | none | none | 6 | 9 |
| outcome | core/src/schema.ts (1) | scripts/five-axis-truth.json (10), scripts/grader-pathology-fixtures.json (7), scripts/grader-pathology-v3h-truth.json (3), scripts/five-axis-cases.jsonl (1), scripts/grader-pathology/v3h.ts (1) | 9 files; widest: docs/reviews/five-axis-literature-grounding.md (20), docs/reviews/five-axis-experiment.md (16), docs/research/five-axis-literature-corpus.md (7) | docs/plans/prompt-eval-cascade-spec.md (2), docs/prompts/next-ticket-cascade.md (2) | docs/handoff/lane-3.md (2), docs/observability.md (2) | 19 | 31 |
| boundary | core/src/context.ts (2), core/src/questions.ts (2), core/src/promptFiles.ts (1), core/src/schema.ts (1) | scripts/grader-pathology-fixtures.json (8), scripts/five-axis-truth.json (5), scripts/grader-pathology-v3h-truth.json (2), scripts/grader-pathology/v3h.ts (1) | docs/reviews/five-axis-experiment.md (2), docs/research/v3h-ontology.md (1), docs/reviews/grader-pathology-results.md (1), docs/reviews/pr-49-pr-body.md (1), docs/reviews/v3h-comparison-results.md (1) | none | 8 files; widest: docs/handoff/lane-1.md (14), docs/IMPROVEMENTS.md (3), docs/assertions/lane-1.md (2) | 21 | 12 |
| affected area | core/src/deepPrompt.ts (1), core/src/schema.ts (1) | scripts/five-axis-truth.json (10), scripts/grader-pathology/v3h.ts (2), scripts/grader-pathology-v3h-truth.json (1) | docs/research/v3h-ontology.md (2), docs/reviews/v3h-comparison-results.md (1) | none | none | 7 | 15 |
| source of truth | core/src/deepPrompt.ts (1), core/src/schema.ts (1) | scripts/five-axis-truth.json (2), scripts/grader-pathology-fixtures.json (1), scripts/grader-pathology-v3h-truth.json (1), scripts/grader-pathology/v3h.ts (1) | docs/reviews/five-axis-axis-quality-scale.md (2), docs/research/v3h-ontology.md (1) | docs/plans/prompt-eval-cascade-features.md (1) | none | 9 | 16 |
| workflow position | core/src/deepPrompt.ts (1) | scripts/five-axis-truth.json (3), scripts/grader-pathology-fixtures.json (2), scripts/grader-pathology-v3h-truth.json (1) | docs/research/v3h-ontology.md (1) | none | none | 5 | 4 |
| ambiguous | core/src/deepFeedback.ts (3) | scripts/eval-grader-pathology.ts (4), scripts/eval-five-axis.ts (2), scripts/grader-pathology/deep-channel.ts (2), scripts/live-check-deep-feedback.ts (2), scripts/live-check-deep-prompt.ts (2) | docs/reviews/grader-pathology-results.md (9), docs/research/five-axis-literature-corpus.md (5), docs/reviews/v3h-comparison-results.md (2), docs/research/v3h-plan.md (1) | docs/prompts/next-ticket-cascade.md (10), docs/plans/prompt-eval-cascade-spec.md (8), docs/plans/prompt-eval-cascade-features.md (5), docs/plans/prompt-eval-cascade-plan.md (2), docs/plans/prompt-eval-cascade-impact-maps.md (1) | docs/handoff/lane-1.md (9), docs/adr/0004-the-session-context-hides-absent-sources.md (2), docs/assertions/lane-1.md (2), docs/ARCHITECTURE.md (1), docs/plans/pr-49-fixes.md (1) | 20 | 7 |
| vague | core/src/analyze.ts (15), core/src/review.ts (2), core/src/types.ts (2), core/src/deepPrompt.ts (1), core/src/patterns.ts (1), core/src/schema.ts (1) | 13 files; widest: scripts/grader-pathology-fixtures.json (12), scripts/five-axis-cases.jsonl (8), scripts/grader-pathology-v3h-truth.json (7) | 8 files; widest: docs/reviews/grader-pathology-results.md (25), docs/reviews/v3h-comparison-results.md (23), docs/reviews/five-axis-experiment.md (10) | docs/plans/prompt-eval-cascade-impact-maps.md (6), docs/plans/prompt-eval-cascade-spec.md (5), docs/plans/prompt-eval-cascade-features.md (3), docs/plans/prompt-eval-cascade-plan.md (3), docs/prompts/next-ticket-cascade.md (2) | docs/ARCHITECTURE.md (1), docs/USAGE.md (1), docs/handoff/lane-1.md (1) | 35 | 35 |

Three facts from the table guide the rest of this file.
The six detail identifiers and the three ground names appear in no product code file.
The product rubric still uses five-axis wording.
The product rubric names most leaf attributes in the anchors of the retired axes, with small wording differences.
The two truth files and the fixtures file record leaf evidence per evaluation draft.
These three files are the place where attribute names are already in use.

I read the ten mandatory source groups in the given order.
No supporting source groups were read beyond those ten groups.
I fetched eight record URLs.
Six returned an abstract or a landing page with an abstract.
One returned no content and one returned PDF content only.
Every grounding in this file is therefore abstract-level or corpus-summary-level.

| Record | URL | Result | Use in this file |
|---|---|---|---|
| REC-A3 | https://aclanthology.org/2025.acl-long.292/ | Landing page with the abstract; the 21 properties are not listed. | No attribute rests on REC-A3 alone. |
| REC-A4 | https://arxiv.org/abs/2606.19644 | Abstract; it names the triad and its stage-dependent associations. | The Context, Specificity, and Verification reading of the three tops. |
| REC-E1 | https://arxiv.org/abs/2603.10477 | Abstract; it names the nine axes. | The three prompt criteria are routed as not placed. |
| REC-D3 | https://arxiv.org/abs/2212.07769 | Abstract; it names no ambiguity classes. | Selective clarification and the penalty for unnecessary questions. |
| REC-A6 | https://arxiv.org/abs/2608.27621 | Abstract; small wording changes substantially affect output quality. | The decision to list common variants in each lexicon entry. |
| REC-A10 | https://arxiv.org/abs/2611.20195 | Abstract; it names six obligation kinds and three effect sizes. | The invariant, negative requirement, tie-break, and exception attributes. |
| REC-A1 | https://ieeexplore.ieee.org/iel7/8559684/8559685/08559686.pdf | Failed; no content returned. | Corpus summary only. |
| REC-C8 | https://aclanthology.org/2025.ijcnlp-long.128.pdf | Failed; the fetch tool rejects PDF content. | Corpus summary only. |

## Attribute enums

Each class below starts with the existing v3h leaves and adds extensions from the corpus and the packet.
The six classes hold 6, 5, 6, 9, 5, and 6 attributes, 37 in total.
The Ground field names the changeReq ground that an attribute satisfies.
The verdict on the three grounds follows the six classes.
Every ambiguous counterpart names an entry of the lexicon in the next section.
A conditional attribute follows the rule that nonFunctional already has: count it when the draft states it, and let absence neither help nor hurt.

### systemContext

- Affected area: The draft names the product area, view, or feature that the change touches. Source: existing v3h leaf. Ground: none. Ambiguous counterpart: the app, the system, the codebase.
- Source of truth: The draft names a ticket, design document, or benchmark that settles the requirement. Source: existing v3h leaf; REC-A1 (set-level traceability). Ground: none. Ambiguous counterpart: the docs, the spec.
- Workflow position: The draft states where the task sits in the workflow, such as its trigger or the step before it. Source: existing v3h leaf. Ground: none. Ambiguous counterpart: as usual.
- Platform or environment fact: The draft states a runtime, framework, language version, device, or deployment setting that the change assumes. Source: packet system-prompt-design.md (context and background information); packet SKILL.md (model-specific assumptions); REC-A4 (Context). Ground: none. Ambiguous counterpart: the environment, the stack.
- Scale or load fact: The draft states the volume, frequency, or size of the data that the system handles today. Source: packet template-systems.md (task complexity variable); packet SKILL.md (task complexity). Ground: none. Ambiguous counterpart: a lot of.
- Term definition: The draft defines a project-specific word that it uses. Source: packet system-prompt-design.md (define technical terms); packet critical-thinking SKILL.md (definitional claims need consistency); REC-D3. Ground: none. Ambiguous counterpart: none.

Conditional attributes: platform or environment fact, scale or load fact, and term definition.

### taskContext

- Current behaviour or existing parts: The draft states what the affected parts do today or which existing parts the task builds on. Source: existing v3h leaf. Ground: none. Ambiguous counterpart: the existing code, the current implementation.
- Contextual invariant: The draft pins an existing behaviour, flow, or record as unchanged or as something that must keep working. Source: existing v3h leaf; REC-A10 (invariants). Ground: none. Ambiguous counterpart: without breaking anything.
- Observed problem evidence: The draft gives a stack trace, an error message, a wrong result, or steps that reproduce the problem. Source: REC-C6 (stacktrace and repro code); packet cot-patterns.md (code debugging steps). Ground: none. Ambiguous counterpart: bug, error, issue, problem, crash.
- Stated assumption: The draft marks a condition as true without proof, for example with the word assume. Source: packet critical-thinking SKILL.md (hidden assumptions); packet system-prompt-design.md (acknowledge limitations); REC-A10 (unsupported assumptions); REC-D8. Ground: none. Ambiguous counterpart: obviously.
- Negative requirement or non-goal: The draft states a behaviour the change must not produce, an input it must reject, or a change that is out of scope. Source: REC-A10 (negative requirements); packet system-prompt-design.md (inclusion and exclusion criteria); REC-A8. Ground: none. Ambiguous counterpart: the rest, everything else.

Conditional attributes: observed problem evidence, stated assumption, and negative requirement or non-goal.
Boundary rule: a sentence that pins an existing thing is the contextual invariant.
A sentence that bounds the new work is the negative requirement or non-goal.

### functional

- Capability: The draft states what the change lets the user or the system do. Source: existing v3h leaf. Ground: functional. Ambiguous counterpart: improvement, enhancement, fix, functionality, support, make it better.
- Beneficiary or applicability: The draft states who benefits or when the behaviour applies. Source: existing v3h leaf. Ground: functional. Ambiguous counterpart: as needed, the user.
- Input-output contract: The draft states what goes in, what comes out, and what must hold. Source: existing v3h leaf; REC-C8 (explicit input and output specifications). Ground: functional. Ambiguous counterpart: behaviour, logic, validation, the data.
- Worked example: The draft shows one sample input with the output or result that it must produce. Source: REC-C8; packet few-shot-patterns.md (input-output pairs); packet SKILL.md (pitfalls table). Ground: functional. Ambiguous counterpart: or something.
- Precedence or tie-break rule: The draft states which rule, record, or order applies when two could apply. Source: REC-A10 (tie-breaking rules); REC-D8 (underspecification); packet system-prompt-design.md (evaluate trade-offs). Ground: functional. Ambiguous counterpart: when appropriate.
- Failure or exception behaviour: The draft states what the change does on invalid input or when a dependency fails. Source: REC-A10 (exception handling); packet system-prompt-design.md (error handling and uncertainty protocols); packet cot-patterns.md (fallback strategies). Ground: functional. Ambiguous counterpart: handling, edge cases, reliability.

Conditional attributes: worked example, precedence or tie-break rule, and failure or exception behaviour.

### nonFunctional

This class lists quality-attribute kinds, and the frozen decision keeps the detail conditional and stated-only.
The four kinds marked as analogy rest on packet passages about prompt systems, applied to a software change.

- Performance limit: The draft bounds latency, speed, memory, or size with a number or a comparison. Source: existing v3h kind (performance); packet optimization-frameworks.md (response latency). Ground: none. Ambiguous counterpart: performance, speed.
- Security, privacy or safety obligation: The draft requires authentication, data protection, injection safety, or harm prevention for the change. Source: existing v3h kind (security); packet template-systems.md (security considerations); packet system-prompt-design.md (safety guidelines). Ground: none. Ambiguous counterpart: security.
- Accessibility obligation: The draft requires keyboard, screen-reader, contrast, or similar access to the change. Source: existing v3h kind (accessibility). Ground: none. Ambiguous counterpart: accessibility.
- Usability or output-limit obligation: The draft bounds the wording, length, format, or language of what the change produces. Source: existing v3h kind (usability); packet SKILL.md (pitfalls table: too verbose, wrong output format). Ground: none. Ambiguous counterpart: quality, user experience.
- Compatibility or portability obligation: The draft requires the change to work across named browsers, devices, runtime versions, or stored data formats. Source: packet SKILL.md (behaviour varies across models; test across target models), by analogy. Ground: none. Ambiguous counterpart: works everywhere.
- Consistency or determinism obligation: The draft requires the same input to give the same output, or a stable order across runs. Source: packet optimization-frameworks.md (response consistency); packet system-prompt-design.md (behavioural consistency), by analogy. Ground: none. Ambiguous counterpart: consistency.
- Scalability or capacity obligation: The draft states how far the change must grow in users, data, or load. Source: packet system-prompt-design.md (scalable solutions), by analogy. Ground: none. Ambiguous counterpart: scalability.
- Resource or cost limit: The draft bounds the tokens, memory, calls, or money that the change may consume. Source: packet optimization-frameworks.md (token efficiency and token cost); packet SKILL.md (token efficiency). Ground: none. Ambiguous counterpart: efficiency.
- Monitoring or observability obligation: The draft requires logs, metrics, traces, or alerts for the change. Source: packet SKILL.md (monitoring and alerting systems); packet optimization-frameworks.md (continuous monitoring), by analogy. Ground: none. Ambiguous counterpart: logging, monitoring.

### target

- Surface: The draft names the surface where the change lives. Source: existing v3h leaf. Ground: target grounding, together with what changes there. Ambiguous counterpart: the code, the pronoun pointers.
- What changes there: The draft names the surface and states what changes on it. Source: existing v3h leaf. Ground: target grounding, together with the surface. Ambiguous counterpart: change, update, refactoring, tweak.
- Integration point or new-code bound: The draft names an integration point that the material shows, or states an explicit bound for new code. Source: existing v3h leaf. Ground: none. Ambiguous counterpart: integration.
- Enumerated places: Where several places change, the draft names each of them. Source: REC-C3 (over-fixes as a failure class); packet system-prompt-design.md (inclusion criteria); REC-A7 (breadth caution). Ground: none. Ambiguous counterpart: all, everywhere, where needed.
- Disambiguated reference: The draft separates the intended target from a near neighbour that carries a similar name. Source: REC-A1 (unambiguous); REC-D3; packet few-shot-patterns.md (unambiguous solutions). Ground: none. Ambiguous counterpart: the old one, the other one.

Cap rule, unchanged: a name that no material confirms caps this detail at 15 (REC-C10).
Conditional attributes: enumerated places and disambiguated reference.

### consequents

- Named cross-component consequence: The draft names an upstream or downstream component and the effect that the change has on it. Source: existing v3h leaf; packet cot-patterns.md (dependencies between components). Ground: footprint closure. Ambiguous counterpart: without side effects.
- Decision settled or delegated: The draft closes an open choice or explicitly gives it to the agent. Source: existing v3h leaf. Ground: footprint closure. Ambiguous counterpart: best practices, use your judgement.
- Work order: The draft states an order of work, such as measure first. Source: existing v3h leaf; REC-C8 (stepwise breakdowns). Ground: footprint closure. Ambiguous counterpart: at some point.
- Rollback or migration path: The draft states how existing data or users move to the new behaviour, or how the change is undone. Source: packet optimization-frameworks.md (rollback system); packet template-systems.md (version rollback); packet system-prompt-design.md (correction procedures). Ground: footprint closure. Ambiguous counterpart: migration.
- Priority among asks: Where the draft makes several asks, it states which comes first or which is optional. Source: REC-A2 (prioritized). Ground: footprint closure. Ambiguous counterpart: if possible.
- Agent conduct rule: The draft states when the agent must ask, stop, or report uncertainty. Source: REC-D2 (asking when blocked); REC-D3 (selective clarification); packet SKILL.md (pitfalls table: hallucination); packet system-prompt-design.md (uncertainty protocols). Ground: none. Ambiguous counterpart: be careful.

Vacuous rule, unchanged: a kind counts as addressed when the draft states it or the draft's own closures make the instance plainly absent.
Conditional attributes: rollback or migration path, priority among asks, and agent conduct rule.

### Grounds verdict

- Ground 1, functional: EXTEND.
  - A capability label satisfies the ground together with at least one of five obligation labels.
  - The five labels are beneficiary or applicability, input-output contract, worked example, precedence or tie-break rule, and failure or exception behaviour.
  - REC-A10 reports that lightweight structure reduced hidden-test failures by 8.7 percent and explicit behavioural obligations by 47.2 percent.
- Ground 2, target grounding: KEEP.
  - The ground stays a surface label together with the what-changes-there label.
  - The two added target attributes raise the detail band only.
  - REC-C10 supports full grounding only for names that the material confirms, and the cap stays on this detail.
- Ground 3, footprint closure: EXTEND.
  - The ground is satisfied by at least one of five labels.
  - The five labels are named cross-component consequence, decision settled or delegated, work order, rollback or migration path, and priority among asks.
  - The vacuous rule is unchanged.
  - The agent conduct rule does not satisfy this ground, because it limits the agent and closes no footprint question.
- The nonFunctional detail satisfies no ground and stays stated-only.

### Continuity notes

- Proof leaves: the three successCriterions leaves sit directly under their top and have no detail.
  The cascade reply contract carries six attribute arrays, so that top has no labels for the cross-check.
- Placed at the proof top: four candidate attributes belong to the successCriterions leaves and not to a detail.
  They are an edge case with its result, the expected behaviour of a fix, a measurable threshold, and an adversarial input.
  The sources are REC-A10, REC-C8, and the packet skill file.
- Not placed:
  - Draft structure: REC-A10 gives it 8.7 percent, and REC-E1 lists clarity and structure.
  - Feasibility: REC-C10 carries it through the target cap.
  - Atomicity: REC-A7 and REC-A8 apply, and the frozen model does not penalize breadth.
  - Fairness and linguistic quality: REC-E1 names them, and they sit outside a feature-request attribute.
- Band consequence: the count-to-band tables of the v3h prompt assume two or three attributes per detail.
  A one-sentence defect report that names a framework, a page, and a warning now supplies three context attributes.
  The tables therefore need a new derivation.
- Band consequence: the taskContext band lists a top level that its two v3h leaf kinds cannot reach.
  The extended class makes that level reachable.
- Truth continuity: a defect description counted today as current behaviour would take the observed problem evidence label here.
  The count for such a sentence would not change.
- Truth continuity: the extension of grounds 1 and 3 changes which drafts reach the changeReq bands.
  The three risen mid-case truths and the delegation pair therefore need a new derivation.
- Sentence rule: the features file states that one sentence counts in exactly one leaf.
  The v3h worked examples must be re-checked under that rule before they seed the new prompt.
  The caller must fix one reading before banding 37 attributes.
- Coupling watch-list: REC-H5 and REC-H2 recommend a merge of coupled criteria.
  - Contextual invariant with negative requirement or non-goal.
  - Observed problem evidence with current behaviour or existing parts.
  - Failure or exception behaviour with the proof leaf for conditional behaviour.
  - Worked example with the proof leaf for an outcome statement.
  - Precedence or tie-break rule with input-output contract.
  - Enumerated places with named cross-component consequence.
  - Work order with priority among asks.
  - Decision settled or delegated with agent conduct rule.
  - Disambiguated reference with negative requirement or non-goal.

## Ambiguous-noun lexicon

The lexicon has 59 entries.
An entry is one noun or one chunk of two or three contiguous words.
Words in parentheses are variants of the entry.
A chunk carries the tag [chunk].
Reading rule: an entry yields a note only when the attribute it shadows is absent from the draft.
The rule tier can decide that absence with signals it already has.
These signals are path and identifier matches, a nearby number, a to-phrase, and outcome words.
The rule follows REC-D3, which reports a penalty for unnecessary questions, and REC-D5, which prices user attention.
REC-A6 reports high wording sensitivity, so each entry lists its common variants and not one spelling.
The five groups are working classes.
The fetched REC-D3 abstract names no ambiguity classes, so the groups need a check against the full text.
The packet pitfalls table contributes the entries that signal a missing example, an open case list, and a presumed fact.

**Group 1: pointers and whole-system targets** (basis: PRONOUNS, BROAD, REC-A1 unambiguous)

| # | Entry | Shadows | Why it is ambiguous |
|---|---|---|---|
| 1 | it, this, that, them, these, those | target: surface | The word indicates an object that the draft does not name, so the agent must recover the referent from context it cannot see. |
| 2 | stuff, things | functional: capability | The noun names an unspecified amount of unspecified work. |
| 3 | [chunk] the thing | functional: capability | The phrase can name any object, so neither the target nor the change is known. |
| 4 | [chunk] the app (the application, the website, the site, the project) | systemContext: affected area | The phrase names the whole product, so any part of it could be the place to change. |
| 5 | [chunk] the system (the frontend, the backend) | systemContext: affected area | The phrase names a whole layer, so no area inside it is identified. |
| 6 | [chunk] the codebase (the repo, the repository) | systemContext: affected area | The phrase names all the code, so no file, function, or component is identified. |
| 7 | [chunk] the code | target: surface | The phrase names the code as a whole, so no location for the change is known. |
| 8 | all, every, everywhere, everything | target: enumerated places | The word includes every member of an unnamed set, so the agent cannot list what to change. |
| 9 | [chunk] the whole (the entire) | target: enumerated places | The phrase enlarges the named object to all of it without stating which parts matter. |

**Group 2: unspecified change or capability** (basis: VAGUE_VERBS in noun form, REC-D2 missed argument, packet pitfalls table)

| # | Entry | Shadows | Why it is ambiguous |
|---|---|---|---|
| 10 | change, update, modification, adjustment | target: what changes there | The noun states that something will differ, not what the difference is. |
| 11 | refactoring, tweak, cleanup, optimization | target: what changes there | The noun names a kind of rework without the difference between the current and the wanted state. |
| 12 | fix, improvement, enhancement | functional: capability | The noun states a direction or an outcome without the behaviour that produces it. |
| 13 | functionality, support | functional: capability | The noun names a category of work, not one thing the user can do afterwards. |
| 14 | [chunk] the data (the state, the output) | functional: input-output contract | The phrase names what the change handles without its shape, its source, or its expected content. |
| 15 | some, several, various, multiple, more | functional: input-output contract | The word states an unspecified count, so the extent of the result is unknown. |
| 16 | [chunk] the user (the users) | functional: beneficiary or applicability | The phrase names no role, so the beneficiary and the applicable cases are open. |
| 17 | [chunk] make it work | functional: input-output contract | The phrase names a desired end without the behaviour that counts as working. |
| 18 | [chunk] make it better (make it faster, nicer, simpler) | functional: capability | The phrase is a wish without a subject, so no capability is stated. |
| 19 | [chunk] clean up (tidy up) | target: what changes there | The phrase names an intent, not the difference between the current and the wanted state. |
| 20 | [chunk] deal with (sort out, look into, look at) | functional: capability | The phrase names an activity, not the result that must hold afterwards. |
| 21 | [chunk] work on (help me with) | functional: capability | The phrase names an area of effort, not a result. |
| 22 | behaviour, logic | functional: input-output contract | The noun names what produces a result without stating which inputs give which outputs. |
| 23 | validation | functional: input-output contract | The noun states that checks exist, not which inputs fail or what happens then. |
| 24 | handling | functional: failure or exception behaviour | The noun states that cases are processed, not which cases or how. |
| 25 | [chunk] edge cases | functional: failure or exception behaviour | The phrase names the difficult inputs as a class, without one input and its expected result. |
| 26 | [chunk] and so on (also the single word etc.) | functional: failure or exception behaviour | The marker leaves a list open, so the agent decides which items exist. |
| 27 | [chunk] as needed (in some cases) | functional: beneficiary or applicability | The phrase leaves the condition that triggers the behaviour to the agent. |
| 28 | [chunk] when appropriate | functional: precedence or tie-break rule | The phrase names a choice point without the rule that decides it. |
| 29 | [chunk] or something (something like) | functional: worked example | The phrase suggests an example without the input and the expected output. |

**Group 3: defects without evidence** (basis: DONE_PARTIAL nouns, REC-C6)

| # | Entry | Shadows | Why it is ambiguous |
|---|---|---|---|
| 30 | bug, error, exception, issue, problem, crash | taskContext: observed problem evidence | The noun labels a defect without the trace, the wrong result, or the steps that show it. |

**Group 4: unmeasured quality** (basis: SUBJECTIVE in noun form, packet pitfalls table)

| # | Entry | Shadows | Why it is ambiguous |
|---|---|---|---|
| 31 | performance, speed | nonFunctional: performance limit | The noun names a quality without a number or a comparison that bounds it. |
| 32 | security | nonFunctional: security, privacy or safety obligation | The noun names a concern without the threat, the asset, or the protection that the change must provide. |
| 33 | accessibility | nonFunctional: accessibility obligation | The noun names a goal without the users, the devices, or the checks that satisfy it. |
| 34 | quality | nonFunctional: usability or output-limit obligation | The noun names no measurable property, so any test could count as passing. |
| 35 | [chunk] user experience (UX) | nonFunctional: usability or output-limit obligation | The phrase names an impression, not an observable property of the change. |
| 36 | scalability | nonFunctional: scalability or capacity obligation | The noun names a direction of growth without the limit that the change must reach. |
| 37 | efficiency | nonFunctional: resource or cost limit | The noun names economy without the resource or the budget that bounds it. |
| 38 | consistency | nonFunctional: consistency or determinism obligation | The noun names a wanted regularity without the inputs, the outputs, or the runs that must agree. |
| 39 | reliability | functional: failure or exception behaviour | The noun names a wanted condition without the failures to handle or the rate to hold. |
| 40 | logging, monitoring | nonFunctional: monitoring or observability obligation | The noun names a capability without the events, the fields, or the destination. |
| 41 | [chunk] works everywhere | nonFunctional: compatibility or portability obligation | The phrase names no platform, version, or device, so the compatibility obligation is unknown. |

**Group 5: open choices and presumptions** (basis: REC-D8, REC-A10, packet pitfalls table)

| # | Entry | Shadows | Why it is ambiguous |
|---|---|---|---|
| 42 | [chunk] as usual | systemContext: workflow position | The phrase presumes a known position in the workflow without the trigger or the step. |
| 43 | [chunk] the docs (the spec, the documentation) | systemContext: source of truth | The phrase names a set of documents without the one that settles the requirement. |
| 44 | [chunk] without breaking anything (do not break anything) | taskContext: contextual invariant | The phrase forbids an unnamed set of effects, so no existing behaviour is pinned. |
| 45 | [chunk] the rest (everything else) | taskContext: negative requirement or non-goal | The phrase excludes an unnamed part of the system from the change. |
| 46 | [chunk] the existing code (the current implementation) | taskContext: current behaviour or existing parts | The phrase refers to the code of today without stating what it does. |
| 47 | obviously | taskContext: stated assumption | The word treats a condition as known without stating it, so the agent inherits an invisible assumption. |
| 48 | [chunk] best practices (the usual way, the standard way) | consequents: decision settled or delegated | The phrase delegates a choice to an unnamed convention, so the agent selects the standard. |
| 49 | [chunk] use your judgement | consequents: decision settled or delegated | The phrase delegates an unnamed set of choices, so the agent cannot tell which choices are closed. |
| 50 | [chunk] be careful | consequents: agent conduct rule | The phrase requests caution without the step that needs care or the action to take. |
| 51 | [chunk] the environment (the setup, the stack) | systemContext: platform or environment fact | The phrase refers to a runtime context that the draft does not describe. |
| 52 | [chunk] a lot of (lots of) | systemContext: scale or load fact | The phrase states an unnamed quantity, so no size or volume bounds the design. |
| 53 | [chunk] where needed (where relevant) | target: enumerated places | The phrase leaves the set of places to change to the agent. |
| 54 | [chunk] if possible | consequents: priority among asks | The phrase marks an ask as optional without a rank among the other asks. |
| 55 | [chunk] at some point | consequents: work order | The phrase postpones work without a position in the order of work. |
| 56 | migration | consequents: rollback or migration path | The noun names the move of data without its path, its order, or its undo. |
| 57 | integration | target: integration point or new-code bound | The noun names a connection without the point where the new code attaches. |
| 58 | [chunk] without side effects | consequents: named cross-component consequence | The phrase forbids effects on unnamed components, so no consequence is stated. |
| 59 | [chunk] the old one (the other one) | target: disambiguated reference | The phrase selects a target by an unclear comparison, so a near neighbour could be changed instead. |

### Subsumption of the existing pattern lists

Full word-level subsumption holds for PRONOUNS, BROAD, and the defect nouns.
The verb and adjective lists are subsumed in noun and chunk form only.

| Existing list | Entries the lexicon subsumes | Deliberately dropped, with reason |
|---|---|---|
| PRONOUNS: it, this, that, these, those, them, stuff, things, the thing | All nine words, through entries 1 to 3. | None. |
| BROAD: all, every, everything, everywhere, entire, whole, the app, the application, the project, the codebase, the code, the repo, the repository, the site, the website, the system, the frontend, the backend | All eighteen words, through entries 4 to 9. | None as notes; the list stays an input of the rule pre-check scope dimension. |
| SUBJECTIVE: 26 adjectives | better, nicer, cleaner, smaller, bigger, modern, good, great, nice, beautiful, pretty, clean, simpler, optimal, best, and professional map to entry 34; faster, slower, and performant to entry 31; efficient to entry 37; scalable to entry 36; robust to entry 39; user-friendly and intuitive to entry 35; properly and correctly to entry 48. | All 26 adjectives as match words: the lexicon holds nouns and chunks. |
| VAGUE_VERBS: 24 verb entries | As chunks: clean up, tidy up, the make-it phrases, look into, look at, deal with, sort out, work on, help with. As nouns: improve, enhance, optimize, refactor, tweak, change, update, modify, adjust, fix. | polish, modernize, rework, redo, handle, and check, and every bare verb form: verbs are outside a noun lexicon, and check and help also match precise drafts. The list stays an input of the rule pre-check action dimension. |
| DONE_PARTIAL: 20 entries | The nouns error, bug, and exception, and the crash words in noun use, through entry 30, which adds issue and problem. | The 16 other entries: three time markers, four verbs or participles, six negations, undefined, null, and the HTTP status codes; they are not ambiguous nouns and stay inputs of the rule pre-check success criteria dimension. |

Two residuals follow from the noun-only shape of the lexicon.
A vague verb or a subjective adjective with a concrete object no longer earns a note when no noun entry matches its object.
The quick review covers both cases at the model tier, because it judges attributes with synonyms included.
If the operator wants no regression at the rule tier, the subjective adjectives can stay as a separate number-guarded list beside the lexicon.
Notes corpus cases that pin the old rule names would need a new pinning when the rule names change.

## KILL check

Verdict: no part of the collected design contradicts a corpus concept, so no stop condition fires.
The enums keep the frozen v3h decisions on union banding, the three-ground structure, stated-only nonFunctional, the target cap, and the vacuous rule.
Three recorded cautions apply, and the caller should weigh them.
First, granularity raises the leaf labels from two or three to between five and nine per detail.
REC-H6, REC-H3, and REC-H10 report that finer taxonomies and more complex rubrics lower judge accuracy and agreement.
REC-H2 reports that a richer rubric does not automatically improve evaluation.
The labels now feed a cross-check that can reject a reply.
This accuracy loss can remove valid scores, so the pre-registered reject-rate measurement becomes the deciding test.
Second, the bands reward more attributes in a way that count-rewarded specification can distort.
REC-C9 reports diminishing returns for overly specific constraints, and REC-D8 reports that underspecified prompts regress more often.
REC-A7 reports that breadth costs outcome success.
No collected attribute may scale with the number of items it lists.
The priority attribute ranks asks instead of counting them.
The conditional attributes therefore need the rule that nonFunctional already has: count them when stated, and let absence neither help nor hurt.
Third, lexicon selectivity matters because REC-D3 reports a penalty for unnecessary questions and REC-D5 prices user attention.
A noun match must therefore yield a note only when the shadowed attribute is absent.
Two properties of the cascade design need a decision before implementation.
The reply contract carries no attribute array for the three successCriterions leaves, so that top has no labels to cross-check.
The count-to-band tables also assume two or three attributes per detail.
One citation needs care.
REC-E5 supports rationale emission, and the cascade emits labels.
The backing for decidable per-item emission is REC-A9 and REC-B5.
The count-band-verify flow stays compatible with REC-B7 only while the quick review requests and emits no reasoning trace.
