# Agent prompt: prompt-evaluation cascade (next filed ticket)

Paste this file into a fresh agent session whose working directory is the main checkout, `/Users/diekgbbtt/preFlight`.
The agent starts at Step 0 and ends only at the operator green light.

## Mission

You are the implementation agent for the ticket of record in Appendix A.
The ticket is a cascade of change requirements for the prompt evaluation system: the quick review, the deep review, and the prompt rewriter.
You own the workflow, the discipline, and the artifacts end to end.
You clarify with the operator only on workflow and macro design directions.
You decide everything else yourself and record the decisions.

## Non-negotiable operating rules

- Ground before you act.
  - Read the grounding files in the "Grounding files" section before Phase A.
  - Read each phase's skill files directly from the file system before that phase starts.
  - Skills are user-invokable for the operator only. You apply them by reading the files at the given paths.
- One plan, kept current.
  - Write `docs/plans/prompt-eval-cascade-plan.md` at the end of Step 0.
  - The plan lists phases, blocking edges, exit artifacts, decisions, and status.
  - Update the plan at every phase exit. Stick to it strictly.
- Tight feedback loops.
  - After every unit slice, run the narrowest available test.
  - After every phase, run the phase gate defined in this prompt.
  - Keep the standing regression gates green from the first implementation slice onward.
- Patterns win over preference.
  - Apply the established patterns of each affected component ubiquitously.
  - Do this also where technical debt invites a deeper refactor of the impacted component.
  - Deviate into deeper refactoring only where the technical complexity does not outweigh the gain.
  - Record every such deviation and its justification in the plan.
- Falsification first.
  - Pre-register refutation conditions before any measurement.
  - A pronounced total contradiction is a stop: report it and halt (the KILL rule).
- Report discipline.
  - Every experiment report follows the `measure-experiment-results` skill template.
  - Within a measurement cycle, change nothing beyond the declared fixes.

## Step 0: land the five-axis-rubric research state

Facts:

- The main checkout is `/Users/diekgbbtt/preFlight`.
- The research state lives at `/Users/diekgbbtt/.local/share/opencode/worktree/5a1ad7/five-axis-rubric`.
- That state is intact and uncommitted. It has never been a git worktree; its branch link was pruned externally.

Procedure:

1. Verify the `dev` branch exists in the main checkout. If it does not, stop and ask the operator.
2. Create a new git worktree from the main checkout with a fresh branch off `dev` (suggested name: `feat/prompt-eval-cascade`). Do the whole cascade in that worktree. Never work directly in `/Users/diekgbbtt/preFlight`.
3. Inventory the research tree against the main checkout. Carry over every file that differs or is missing. Appendix C lists the expected core set; the comparison, not the list, is the authority.
4. Verify the landing: `npm run typecheck`, `npm test`, and `npm run build` pass on the new branch.
5. Commit the landed state with a descriptive message. Do not add agent co-author lines.
6. Write the plan file. Record the landing.

Exit artifact: one commit on the new branch holding the full research state, with green typecheck, tests, and build.

## Phase A: intake and routing

1. Read the ticket of record (Appendix A) in full.
2. Classify the defect profile:
   - The defect is local and narrow, and the ticket already captures a straightforward root cause: skip diagnosis and go to Phase B.
   - Otherwise: run Phase A2 before Phase B.
3. At intake, ask the operator only workflow and macro design questions.

Exit artifact: the classification and the routing decision, recorded in the plan.

## Phase A2 (conditional): critical diagnosis

- Read and follow `/Users/diekgbbtt/.agents/skills/diagnosing-bugs/SKILL.md`.
- Build the tight pass/fail feedback loop first. Everything else consumes it.
- Confirm or refute the root cause captured in the ticket.
- If the diagnosis contradicts the captured root cause, report it and re-route with the operator. This is a workflow direction.

Exit artifact: a diagnosed root cause with evidence, recorded in the plan.

## Phase B: grounding and clarification (grill-with-docs)

- Ground robustly before asking anything:
  - Read `docs/ARCHITECTURE.md`, `docs/LLD.md`, `docs/USAGE.md`, `docs/observability.md`, `CONTEXT.md`, and `CONTRIBUTING.md`.
  - Read the mechanism in code, not only in prose. The rubrics still live in the prompts. The design forces a specific thought process by eliciting the deep reviewer's reasoning steps.
- Run the clarification loop as a grilling interview:
  - `/Users/diekgbbtt/.agents/skills/grill-with-docs/SKILL.md` runs `/Users/diekgbbtt/.agents/skills/grilling/SKILL.md` with `/Users/diekgbbtt/.agents/skills/domain-modeling/SKILL.md`.
- Clear all grey points before you persist anything.
- Then persist thorough descriptions of: the new quick review, the new deep review, the quick notes, and the prompt enhancement.
- During the loop, ask the operator only workflow and macro design questions.

Exit artifact: persisted feature descriptions, and macro directions confirmed by the operator.

## Phase C: route by fix profile (spec policy)

- Narrow and local fix: no new spec. Amend the relevant previously taken design decisions in `docs/adr/`, `docs/plans/`, and `docs/research/`, and record the amendments.
- Global fix or a complete new feature: write a full new spec, or rewrite the existing spec completely, following `/Users/diekgbbtt/.agents/skills/to-spec/SKILL.md`. No interview there; it synthesizes Phase B.
- Break the spec into tickets with `/Users/diekgbbtt/.agents/skills/to-tickets/SKILL.md`.
- Project the spec and tickets into verification predicates with `/Users/diekgbbtt/.agents/skills/to-assertions/SKILL.md`. Integration and e2e predicates live in their own tier, never in the red/green loop.
- Owner sign-off gate: the attribute-enum cross-check supersedes part of the earlier no-rationale decision and bumps `RUBRIC_VERSION`. Measure the cross-check reject rate before shipping (Phase G falsification), and obtain owner sign-off before the merge.

Exit artifact: spec or amendments, tickets, and assertions, published.

## Phase D: impact maps

- Build one impact map per change requirement, one by one, sequentially.
- Each map is exhaustive: from every dependent software component down to the components at the core of the change.
- All components must converse to one coherent design for the new requirements. Leave no stale legacy behind.
- For both agent system prompts, regenerate the fixed few-shot examples and label-balance them.
- Re-verify the component list in "Grounding files" before writing the maps.
- For the map method, read `/Users/diekgbbtt/.agents/skills/map-dependencies/SKILL.md`.
- For example hygiene, read `/Users/diekgbbtt/.agents/skills/audit-data-contamination/SKILL.md`.

Exit artifact: one persisted impact map per change requirement.

## Phase E: attribute collection from literature

- Dispatch exactly one subagent for the collection. The ticket mandates this.
- The subagent greps the gathered documents for the existing part identifiers, reads every relevant surveyed paper fully, and then stops.
- Output, as the ticket specifies:
  - An extensive list of concrete attributes mapped to the middle-layer parts, structured as enum classes of values. Start from the current attribute list and extend it. Keep the list concise and thorough.
  - The ambiguous-noun list for the quick notes: translate the collected concrete nouns to their ambiguous counterparts, and survey the literature on ambiguous prompts.
- Ground every minted attribute in the source concepts of `docs/research/five-axis-literature-corpus.md`.
- Assess whether the discovery forces a consequent change to the functional spec (algorithms and data structures). If you are not confident, ask the operator before proceeding.
- If the eventual design cannot respect the source concepts, stop and report (KILL rule).
- For the collection loop, read `/Users/diekgbbtt/.agents/skills/research/SKILL.md`.

Exit artifact: structured attribute enums and the ambiguous-noun list, persisted; spec adjustments assessed and recorded.

## Phase F: implementation (tdd)

- Follow `/Users/diekgbbtt/.agents/skills/tdd/SKILL.md` regardless of the defect profile.
- Red before green. One seam, one test, one minimal implementation per cycle.
- Agree the test seams with the operator before the first test. This is a workflow direction.
- Mechanize the assertions from Phase C in the integration and e2e tiers only.
- Wire observability so every grader call, rejection, and cross-check outcome lands on langfuse. See `docs/observability.md`, `core/src/observability.ts`, and `/Users/diekgbbtt/.agents/skills/langfuse/SKILL.md`.
- Known implementation targets from the ticket: the `QUICK_SYSTEM` instruction line, the schema addition, the `parseDimensions` cross-check, deep review adoption, the rewriter template, the quick notes ambiguity list, the 25/50/25 weight redistribution, the `RUBRIC_VERSION` bump, and the eval-harness extension with the dormant attribute-accuracy proxy metric.
- Refactoring belongs to the review stage, not to the red/green loop. Read `/Users/diekgbbtt/.agents/skills/code-review/SKILL.md` at that stage.

Exit artifact: every cascade ticket green in the worktree.

## Phase G: measurement

- Read and follow `/Users/diekgbbtt/.agents/skills/measure-experiment-results/SKILL.md`.
- Write the measurement plan first. Pre-register thresholds and refutation conditions.
- Repeat the prior experiment suites at equal or greater scope: t0 correctness, trajectory saturation and stagnation, the delegation pair, and the quick review benchmark.
- Add the new measurements:
  - The reject rate of the count-derived cross-check on the existing test cases (the falsification gate).
  - The dormant attribute-accuracy proxy metric.
- Compare against the recorded baselines in `docs/measurements/grader-pathology-2026-12-09/` and the reports in `docs/reviews/`.
- Use the standing harness reference in Appendix B. Rebuild bundles after every source change. `/tmp` is wiped on server restart.
- Within a cycle, report only. Declare fixes, then re-measure.
- For verdict rigor, read `/Users/diekgbbtt/.agents/skills/statistical-testing/SKILL.md` and `/Users/diekgbbtt/.agents/skills/estimate-sample-size/SKILL.md`.

Exit artifact: persisted reports with verdicts, and a resolved falsification gate (ship, adjust, or stop).

## Phase H: land, e2e, green light

1. Merge the feature branch into `dev`.
2. Rebuild the running stack from `dev`. The stack is built from `dev`.
3. Run the e2e tier against the dev-built stack. Use the walkthrough predicates from Phase C.
4. Request the operator green light on the landed state.
5. On green light, report the final verdict. On refusal, fix and re-enter Phase G or Phase H per the operator's direction.

Exit artifact: operator green light. This is the only normal termination.

## Skills to read from the file system

Verify each path exists before you rely on it. If a skill file is missing, ask the operator.
Some skills also have mirrors under `/Users/diekgbbtt/.config/opencode/skills/`; the paths below are canonical.

Named by the operator (must read):

| Skill | Path | Use when |
|---|---|---|
| grilling | `/Users/diekgbbtt/.agents/skills/grilling/SKILL.md` | Phase B interview |
| critical-thinking-logical-reasoning | `/Users/diekgbbtt/.agents/skills/critical-thinking-logical-reasoning/SKILL.md` | Any phase gate, diagnosis, or falsification judgment |
| langgraph-docs | `/Users/diekgbbtt/.agents/skills/langgraph-docs/SKILL.md` | Agent-graph work in the review lanes |

Phase skills (must read at phase start):

| Skill | Path | Phase |
|---|---|---|
| grill-with-docs | `/Users/diekgbbtt/.agents/skills/grill-with-docs/SKILL.md` | B |
| diagnosing-bugs | `/Users/diekgbbtt/.agents/skills/diagnosing-bugs/SKILL.md` | A2 |
| to-spec | `/Users/diekgbbtt/.agents/skills/to-spec/SKILL.md` | C |
| to-tickets | `/Users/diekgbbtt/.agents/skills/to-tickets/SKILL.md` | C |
| to-assertions | `/Users/diekgbbtt/.agents/skills/to-assertions/SKILL.md` | C |
| tdd | `/Users/diekgbbtt/.agents/skills/tdd/SKILL.md` | F |
| langfuse | `/Users/diekgbbtt/.agents/skills/langfuse/SKILL.md` | F |
| measure-experiment-results | `/Users/diekgbbtt/.agents/skills/measure-experiment-results/SKILL.md` | G |

Brainstormed candidates (read before the phase that needs them; adopt if useful):

| Skill | Path | Use when |
|---|---|---|
| domain-modeling | `/Users/diekgbbtt/.agents/skills/domain-modeling/SKILL.md` | Phase B, via grill-with-docs |
| ask-questions-if-underspecified | `/Users/diekgbbtt/.agents/skills/ask-questions-if-underspecified/SKILL.md` | Phase B interview shape |
| map-dependencies | `/Users/diekgbbtt/.agents/skills/map-dependencies/SKILL.md` | Phase D impact maps |
| sequence-work | `/Users/diekgbbtt/.agents/skills/sequence-work/SKILL.md` | Plan blocking edges and ordering |
| audit-data-contamination | `/Users/diekgbbtt/.agents/skills/audit-data-contamination/SKILL.md` | Phase D few-shot regeneration |
| enumerate-failure-modes | `/Users/diekgbbtt/.agents/skills/enumerate-failure-modes/SKILL.md` | Failure-locus targeting in D and E |
| research | `/Users/diekgbbtt/.agents/skills/research/SKILL.md` | Phase E subagent method |
| falsifiability-audit | `/Users/diekgbbtt/.agents/skills/falsifiability-audit/SKILL.md` | Phase G pre-registration |
| establish-empirical-baseline | `/Users/diekgbbtt/.agents/skills/establish-empirical-baseline/SKILL.md` | Phase G baselines |
| estimate-sample-size | `/Users/diekgbbtt/.agents/skills/estimate-sample-size/SKILL.md` | Phase G runs per state |
| statistical-testing | `/Users/diekgbbtt/.agents/skills/statistical-testing/SKILL.md` | Phase G verdicts |
| code-review | `/Users/diekgbbtt/.agents/skills/code-review/SKILL.md` | Post-tdd review stage |
| writing-for-agents | `/Users/diekgbbtt/.agents/skills/writing-for-agents/SKILL.md` | Persisted agent-facing feature descriptions |

## Grounding files

Project:

- `CONTEXT.md`: the repository glossary. Use its vocabulary verbatim in code, tests, docs, and tickets.
- `docs/ARCHITECTURE.md`: architecture. The ticket names it explicitly.
- `docs/LLD.md`: low-level design.
- `docs/USAGE.md`: user-facing behavior.
- `docs/observability.md`: the langfuse observability platform.
- `docs/adr/`: architecture decision records.
- `CONTRIBUTING.md`: coding standard.

Research and prior results:

- `docs/research/five-axis-literature-corpus.md`: the 50-record literature corpus and the REC-H addendum. The mandatory concept source.
- `docs/research/five-axis-ontology.md`, `docs/research/five-axis-research-question.md`, `docs/research/five-axis-dare-log.md`.
- `docs/research/v3h-ontology.md`, `docs/research/v3h-plan.md`, `docs/research/v3h-research-question.md`: the hierarchical three-axis model, its frozen decisions, and its pre-registered acceptance.
- `docs/reviews/v3h-comparison-results.md`: v3h results through fix cycle 2.
- `docs/reviews/grader-pathology-results.md`: the first experiment and root-cause attribution.
- `docs/reviews/five-axis-literature-grounding.md`, `docs/reviews/five-axis-experiment.md`.

Components (re-verify in Phase D):

- `core/src/review.ts`: `QUICK_SYSTEM` rubric prompt and the reply parser.
- `core/src/schema.ts`: reply schema and `RUBRIC_VERSION`.
- `core/src/gate.ts`: send gates and the collective score.
- `core/src/quick.ts`: the quick review service.
- `core/src/deepPrompt.ts`, `core/src/deepFeedback.ts`, `core/src/deepView.ts`: the deep review lane.
- `core/src/patterns.ts`: the literal ambiguous-word note matching that the quick notes replace.
- `core/src/questions.ts`, `core/src/groundedOptions.ts`, `core/src/context.ts`: question and context services.
- `core/src/observability.ts`: langfuse wiring.
- `core/test/quickPrompt.test.ts`: the rubric prompt test seam.
- `extension/`: the panel UI. The ticket expects no UI change for the first change requirement.
- `e2e/`: the walkthrough tier.
- `scripts/`: the research harness (see Appendix B).

## Termination conditions

- Normal termination: the operator green light after Phase H.
- The final message must state: the verdict, the artifacts, the measurement results, and the residual items.
- Each phase exits only when its exit artifact is persisted and its gate is met.
- Hard stops. Stop and ask the operator when any of these fires:
  - A KILL condition: the implementation cannot respect the source concepts in `docs/research/five-axis-literature-corpus.md`.
  - The falsification gate rejects shipping: the cross-check reject rate is too high on the existing test cases.
  - Grey points survive the grilling loop.
  - `dev` is missing, or the running stack cannot be built from `dev`.
  - Budget or scope limits declared by the operator are exhausted.
- Never end silently.

## Appendix A: ticket of record

Punctuation is normalized (em dashes to hyphens, curly quotes to straight). Wording is otherwise verbatim.

> your should clariy with me only the workflow and macro design directions.
>
> New considerable work item. This is a cascade of change requirement that aims to improve the prompt evaluation system. In both the quick and deep review and the prompt rewriter. It characterizes more thoroughly the leaf enums of the multi-layered model, with more concrete attributes, supported by chain of thought helper verbatims in the prompts. Overall attempts to converge both the quick, deep and prompt improvement feature to a coherent better design.
>
> The change that touch upon the fundamental lower domain model level, or broader architecture, is principlised on the relevant research findings that we have recently found out when we surveyed and synthetised literature and persisted in docs/research/five-axis-literature-corpus.md. Make sure that the eventual implementation effectively respects the source's concepts.
>
> There are a cascade of change requirements, eventually ended by extensive measurements as done so far with the discipline illustrated in @measuring-experiment-results.
>
> The first fundamental change requirement that all other downstream depend on is purely synonyms enumeration-based prompt specification evaluation, the leafs of the multi-layered model gain a very extensive list of representative attributes that both the quick and deep and the rewriter evaluate.
> Core evolution: each middle-level axis gains a pre-defined static array of anchor-attribute labels. Complexity: moderate. Schema, one instruction line in QUICK_SYSTEM, parseDimensions cross-check, tests, eval-harness extension.
>
> - Drift: low. Axes, scale, gates, levels, and sum unchanged; additive field; no UI change required. Needs a RUBRIC_VERSION bump and owner sign-off, since it supersedes part of the earlier "no rationale" decision: the model now emits attribute labels, not justifications.
> - Backing found beyond the survey: unlocks the eval framework's dormant attribute-accuracy proxy metric, which was defined as conditional on exactly this kind of per-axis attribute emission. It also targets one of the previously surfaced failure locus directly: the successCriterions 20-anchors are countable attributes, and compression is the model failing to count them (A4 documents the analogous self-annotation under-scoring of context).
> - Falsification risk: if enumerated labels disagree with the model's own integers systematically, the cross-check will reject many valid replies; measure reject rate with the harness before shipping, on the existing test cases.
>
> The first consequent change is the collective quality score math formula, since I expect way more attributes to cluster under change requirement, I want to redistribute weights as 25/50/25 respectively for context/changeReq/successCriterions. With the same union formula from middle to top for context and successCriterions and a proportionally scaled one for change requirement.
>
> The attributes list must stay concise and thorough. You can ground on the current list of attributes, although they are quite sparse in a description in prose. You should extend it, by surveying from the gathered literature on prompts for software engineering as many as possible concrete attributes that can be mapped to the middle-layer parts, start grepping through the documents for the existing parts identifiers. Eventually strucutre minted attributes classes in enum list of values.
>
> The quick and deep reviews should reflect this new enum. Particularly, the quick review agent should literally judge whether these enum values are present (detecting synonims as well). The integer score stays. The parser cross-checks: a reported score more than one step from the count-derived score is rejected or flagged. That cross-check is a structured verifier, not the declined prose rationale. Moreover, the quick notes (suggestions) are likewise adjusted to this model, moving from rigid literals verifications to more contextual prompt specifications assessment - currently they are yielded by matching literally for ambiguous general words, such as change or update; now, an exhaustive list of independently ambiguous nouns, or chunk of contiguous ambiguous words, that you may get by translating the collected concrete nouns to the ambiguous counterpart, and surveying the relevant papers on ambiguous prompts.
> This new count-based enum values quality assessment is basically CheckEval's mechanism (F1, F4 reconciliation).
>
> The Deep review agent must consequently adopt this model as well. Another change in the light of the currently yielded quick review score, it should address the top-level attribute with the lowest score, normalised to the respective weight. I would expect it to query on the system or task context or successCriterions only if they are completely missing, while mostly focusing on change requirement scope - each sub attribute, if relevant should be specified. However, after those have been addressed even superficially, it should still keep its current job: the deep reviewer should gain a solid understanding of what the change requirement technically entails, and craft specific extensive suggestion and respective questions starting from the most impactful ones at the data structures and algorithms level.
> Importantly, as the deep reviewer starts from understanding the problem, it should discriminate irrelevant mid-level attributes (e.g. nonFunctional requirement is irrelevant for a form field error behaviour changes request), and not question about them.
> Another important technical caveat is the integration of answered questions details into the initial assessment of the most details lacking part. As one part might be missing in the drafted prompt, though it was replied to in a question yielded in the current enhancement cycle. As such, the chain of though is: identified part with lowest score → find relevant middle part mssing with higher impact → replied to in the questions? Move on to next relevant middle-part.
>
> Finally the enhanced prompt writer, should likewise rewrite a prompt that renders a template founded into this model, with top-level entities granularity.
>
> Importantly, when it comes to the evaluation of context and successCriterions, documentations, configured for prompt concatenation to preFlight agents through ext settings, may cite relevant data. The deep reviewer and prompt rewriter should copy relevant contextual data from there to the respective suggestions/questions and enhanced prompts.
>
> With the change requirements listed, follows the procedure that you have to execute:
> Initially you have to ground on the current implementation robustly by reading relevant documents: @docs/ARCHITECTURE.md and ask me extensively questions to clarify the specifications of the new functional requirements, diving deeply and thoroughly into the mechanization implemented in code - the rubrics are still specified in the prompts, we try to force a specific thought process by eliciting the reasoning steps of the deep reviewer.
> Once the clarification loop is completed, as you reckon critically that you have cleared out all grey points, persist thorough descriptions of the new quick and deep review, the quick notes and the prompt enhancement.
>
> Next, you have to build an impact map for each new feature change requirement. One by one sequentially. The map should be very exhaustive, it covers all the dependant software components to the ones at the core of each changes, all components should converse to a coherent design for the new feature requirements, nothing stale legacy is left behind. Carefully for both agents system prompts, regenerate and label-balance the fixed examples used for few-shot learning.
> Next, start with the attributes collection loop from literature, once all relevant surveyed paper have been read fully stop, I have already expressed above how to collect and structure the output.
> This discovery of new attributes, may yield a consequent change to the specification of functional requirements, adjusting some algorithms and data structures, carefully assess if needed and ask me questions if non confident.
> Then, move on with the implementation of the change requirements.
> Finally, you have to repeat the experimentations done beforehand.
> Dispatch a subagent for the collection of attributes from the literature.
> Write a plan and stick to it strictly, tight feedback loops.

## Appendix B: measurement harness quick reference

Bundle rebuild (run after every source change; `/tmp` is wiped on server restart):

```
npx esbuild scripts/eval-grader-pathology.ts --bundle --platform=node --format=esm --outfile=/tmp/eval-grader-pathology.mjs --alias:vscode=./scripts/vscode-stub.ts
npx esbuild scripts/debug-v3h-collapse.ts --bundle --platform=node --format=esm --outfile=/tmp/debug-v3h-collapse.mjs --alias:vscode=./scripts/vscode-stub.ts
```

- Never `require()` the bundle. It executes `main()`.
- Verify a fix landed in the bundle with `grep` for its marker sentence before launching a suite.

Standing commands (from the branch root):

```
node /tmp/eval-grader-pathology.mjs docs/measurements/grader-pathology-2026-12-09 --v3h --t0-suite --runs 3
node /tmp/eval-grader-pathology.mjs docs/measurements/grader-pathology-2026-12-09 --v3h --runs 3
node /tmp/debug-v3h-collapse.mjs probe --text it1 --runs 3
node /tmp/debug-v3h-collapse.mjs probe --text guessed --runs 2
```

- The trajectory suite needs a generous timeout (60 minutes). A parallel suite can starve it.
- Regression gates: the collapse probe must report 0 of 3 all-zero; the proof probe must report `successCriterions` 20.
- `--capture-deep` writes `deep-capture.json`. Back it up before a re-capture.

Protocol:

- Deltas use per-axis medians of 3 identical calls. The t0 gate uses worst-run truth match: at least 2 of 3 axes (v3h) or 3 of 5 (v2).
- Tolerance is 5. FM-D integrity: a non-targeted axis decreasing by more than 1 step is a violation.
- Plateau-at-target zeros inflate the raw stagnation rate. Score stagnation stuck-below-target, not raw.

Known defects and carry-over items at research close:

- `rules-benchmark` proof reads 5 against truth 10 (within tolerance, open).
- `catalog-vague` t0 draft is verbatim the Vague example in the v2 prompt (contamination; v3h uses disjoint examples).
- The adapter discards raw replies and confidence. All-zero replies are legal scores.
- Next-cycle items: sentence-granular fixture integration; changeReq footprint-closure outcome labels (ticket #33 linkage); plateau-aware stagnation metric; leaf-presence flags schema (offered, undecided).

## Appendix C: five-axis-rubric inventory (expected core set)

The tree comparison in Step 0 is the authority. This list is the expected core.

- `docs/reviews/`: `v3h-comparison-results.md`, `grader-pathology-results.md`, `five-axis-literature-grounding.md`, `five-axis-experiment.md`
- `docs/research/`: `five-axis-literature-corpus.md`, `five-axis-ontology.md`, `five-axis-research-question.md`, `five-axis-dare-log.md`, `v3h-ontology.md`, `v3h-plan.md`, `v3h-research-question.md`
- `docs/measurements/grader-pathology-2026-12-09/`: `out-t0-base.json`, `out-base.json`, `out-t0-v3hfix2.json`, `out-v3hfix2.json`, `deep-capture.json`, `deep-capture-batch1.json`
- `scripts/`: `eval-grader-pathology.ts`, `debug-v3h-collapse.ts`, `grader-pathology-fixtures.json`, `grader-pathology-v3h-truth.json`, `five-axis-cases.jsonl`, `five-axis-truth.json`, and the `scripts/grader-pathology/` module (`v3h.ts`, `quick-review.ts`, `draft-state.ts`, `deep-channel.ts`, and the rest)
- `docs/prompts/next-ticket-cascade.md`: this file itself
