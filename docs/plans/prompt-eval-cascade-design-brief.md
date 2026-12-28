# Prompt eval cascade - design brief for the team

Status: temporary share brief for the merged cascade (Phase H closed 2026-12-11).
This brief is a reading aid, not a new contract.
The source of truth stays in the spec, the feature descriptions and the impact maps.

## Grounding

| Source | What it settles |
|---|---|
| `docs/plans/prompt-eval-cascade-spec.md` | implementation decisions 1-17, the Phase E amendment, the review-stage amendment and the rule-tier amendment |
| `docs/plans/prompt-eval-cascade-features.md` | the shared model and the four feature descriptions |
| `docs/plans/prompt-eval-cascade-impact-maps.md` | component maps R1-R5 from the original version |
| `docs/research/cascade-attribute-collection.md` | the 37 detail leaves and 3 proof countables, with definitions, sources and ambiguous counterparts |
| `core/src/rubric.ts` | the single code copy: `DETAIL_LEAVES`, `PROOF_LEAVES`, `DETAIL_BANDS`, `TOP_BANDS`, `CHANGE_REQ_GROUNDS`, `deriveTops`, `weightedTotal`, `crossCheckTops` |

Version pins: `RUBRIC_VERSION v3`, `QUICK_PROMPT_VERSION v4`, `DEEP_PROMPT_VERSION deep-v7`, `IMPROVE_PROMPT_VERSION v3`.

Original impact map caveat: R1 and R2 list `core/src/schema.ts` as the home of the cross-check and the weighted total.
The landed code extracts that logic into `core/src/rubric.ts` as the single rubric source; `schema.ts` keeps the reply contract and version constants.
The R1, R2 and R4 consumers are unchanged.

## Cascade at a glance

| Lane | What shipped | Impact map |
|---|---|---|
| Quick review | layered rubric v3: 3 tops, 6 details, 37 detail leaves, 3 proof countables; weighted total 25/50/25; count cross-check | R1, R2 |
| Deep review | same checklists as its silent checklist; targeting chain and D1-D4; optional fresh quick score; deep-v7; reply keeps issues, questions, assumptions, ready | R4 |
| Quick notes | 59-entry absence-guarded ambiguous-noun lexicon on the rule side; subjective adjectives stay a separate note kind; no model call | R3 |
| Rewriter | single responsibility; no placeholders; light labeled sections; omit, never invent; C1-C4 | R5 |

Quick score calculation: `total = round-half-up((context + 2 x changeReq + successCriterions) x 1.25)`, implemented by `weightedTotal()` in `core/src/rubric.ts` and cited in `docs/plans/prompt-eval-cascade-spec.md` implementation decision 5.

## 1. Layered rubric data model (tree)

The tree shows only the layer nodes: the rubric root, the three tops, the six details, and every leaf attribute.
All 37 detail leaves and 3 proof countables are listed under their detail; `(conditional)` marks stated-only leaves.
`nonFunctional` is a detail without a top band and hangs from the root.
All names come from `core/src/rubric.ts`; definitions are in `docs/research/cascade-attribute-collection.md`.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 200, "nodeSpacing": 22, "rankSpacing": 38}}}%%
flowchart TD
  ROOT["<b>Layered rubric v3</b>"]
  ROOT --> CTX["<b>context</b>"]
  ROOT --> CR["<b>changeReq</b>"]
  ROOT --> SC["<b>successCriterions</b>"]
  ROOT -.->|"detail only"| NF["<b>nonFunctional</b>"]

  CTX --> SYSC["<b>systemContext</b>"]
  CTX --> TASKC["<b>taskContext</b>"]
  CR --> FUNC["<b>functional</b>"]
  CR --> TGT["<b>target</b>"]
  CR --> CONS["<b>consequents</b>"]

  SYSC --> LS["Affected area<br/>Source of truth<br/>Workflow position<br/>Platform or environment fact (conditional)<br/>Scale or load fact (conditional)<br/>Term definition (conditional)"]
  TASKC --> LT["Current behaviour or existing parts<br/>Contextual invariant<br/>Observed problem evidence (conditional)<br/>Stated assumption (conditional)<br/>Negative requirement or non-goal (conditional)"]
  FUNC --> LF["Capability<br/>Beneficiary or applicability<br/>Input-output contract<br/>Worked example (conditional)<br/>Precedence or tie-break rule (conditional)<br/>Failure or exception behaviour (conditional)"]
  TGT --> LG["Surface<br/>What changes there<br/>Integration point or new-code bound<br/>Enumerated places (conditional)<br/>Disambiguated reference (conditional)"]
  CONS --> LC["Named cross-component consequence<br/>Decision settled or delegated<br/>Work order<br/>Rollback or migration path (conditional)<br/>Priority among asks (conditional)<br/>Agent conduct rule (conditional)"]
  NF --> LN["Performance limit (conditional)<br/>Security, privacy or safety obligation (conditional)<br/>Accessibility obligation (conditional)<br/>Usability or output-limit obligation (conditional)<br/>Compatibility or portability obligation (conditional)<br/>Consistency or determinism obligation (conditional)<br/>Scalability or capacity obligation (conditional)<br/>Resource or cost limit (conditional)<br/>Monitoring or observability obligation (conditional)"]
  SC --> LP["Named test or check<br/>Outcome statement<br/>Conditional behaviour with result"]

  classDef root fill:#1f2937,stroke:#111827,color:#ffffff,stroke-width:2px;
  classDef top fill:#dbeafe,stroke:#2563eb,color:#0f172a,stroke-width:2px;
  classDef detail fill:#ecfdf5,stroke:#059669,color:#064e3b;
  classDef leaf fill:#ffffff,stroke:#64748b,color:#0f172a;
  classDef proof fill:#f5f3ff,stroke:#7c3aed,color:#3b0764;

  class ROOT root;
  class CTX,CR,SC top;
  class SYSC,TASKC,FUNC,TGT,CONS,NF detail;
  class LS,LT,LF,LG,LC,LN leaf;
  class LP proof;
```

Reading notes:
- The hierarchy has 37 detail leaves across six details: systemContext 6, taskContext 5, functional 6, nonFunctional 9, target 5, consequents 6.
  14 of those leaves are required and 23 are conditional (stated-only).
- The three proof countables sit directly under `successCriterions` with no detail layer.
  The artifact lists 37 detail leaves; adding the 3 proof countables gives 40 leaf labels in the reply model.
- All six details carry a 0-20 band, but only the three tops are cross-checked against their count-derived bands.
  A detail integer is shape-checked only (0-20, step 5, present).
- The cross-check checks every top: one step (5) off flags and keeps the score; more than one step off rejects the whole reply.
  A rejected reply yields no score and discards its issues and questions.
- Label-free tops may use the documented anchors: context 5, changeReq 5, successCriterions 5 or 10.
- `nonFunctional` is a detail score and a checklist, but it satisfies no changeReq ground and does not enter any top band or the weighted total.
- The cross-check counts only known canonical labels.
  Unknown labels never change a count, while the reply's `attributes` object still carries the six detail arrays plus `successCriterions`.
- The model never computes the total; the score path computes `round-half-up((context + 2 x changeReq + successCriterions) x 1.25)` from the tops.
- Freshness keys on `promptHash` and `RUBRIC_VERSION`; the send-gate threshold is the `scoreThreshold` setting (default 65); level thresholds are clear at 80 and up, needs-work 55-79, vague under 55.
- Full leaf definitions, sources and ambiguous counterparts live in `docs/research/cascade-attribute-collection.md`.
  Prompt rendering comes from `core/src/review.ts` (`QUICK_SYSTEM`) and `core/src/deepPrompt.ts` (`detailChecklists()`, `deep-v7`).

## 2. Deep review disambiguation activity (UML activity diagram)

The activity shows the control and data flow of the core deep review round (`deepFeedback`).
The panel trigger adds the surrounding guards: a submit in progress or an aborted signal prevents the call, and a reply for a changed draft is discarded.
The panel returns null for an empty draft before calling the core; the core round still handles an empty draft for direct callers with no model call.
Inside the round, the host prepares `PROMPT`, the deep-v7 model performs the disambiguation reasoning in one call and emits `REPLY`, and the host grounds options and writes `REVIEW` plus `QUESTIONS`.

Legend and UML mapping:
- Blue `H:` actions are host contract steps (extension panel plus core).
- Purple `M:` actions are model reasoning inside the single deep-v7 call; the model never scores.
- Yellow diamonds are decision nodes; `[...]` labels are transition predicates (guards).
- The small unlabeled diamond is a merge node; double circles are activity final nodes; `((start))` is the initial node.
- Colors and the `H:`/`M:` prefix stand in for UML activity partitions, because Mermaid flowcharts do not offer native swimlanes.
- Data identifiers in `UPPER_SNAKE` case inside node labels name the carried data; the side legend below defines each identifier.
- Control flows are solid arrows.
- Reply parsing and validation are host contract steps outside this control and data flow illustration; see `parseDeepReview` in `core/src/schema.ts`.

UML elements present in the activity:
- Initial node: `start`.
- Activity final nodes: `ok`, `error`.
- Action nodes: the blue host actions and the purple model actions.
- Decision nodes with guarded outgoing flows: `DRAFT empty?`, `BUNDLE + PROMPT within budget?`, `detail applies AND unsettled by QA / INSTRUCTIONS?`, `user-settleable?`, `more gaps AND limits open?`.
- Merge node: the unlabeled diamond where the question and issue branches meet.
- Control flows: solid arrows.
- No fork or join node is present: the round is sequential and makes one model call.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 420, "nodeSpacing": 20, "rankSpacing": 28, "padding": 8}}}%%
flowchart TD
  START((start)) --> D_EMPTY{"DRAFT empty?"}
  D_EMPTY -->|"[yes]"| H_EMPTY("H: write REVIEW [empty-draft]<br/>EMPTY_DRAFT_QUESTION; no model call")
  H_EMPTY --> END_EMPTY(((ok)))
  D_EMPTY -->|"[no]"| H_PREP("H: load SESSION + QA; load INSTRUCTIONS if supported + consented<br/>attach QUICK_SCORE only if fresh (hash match, v3)<br/>assemble BUNDLE; build PROMPT (deep-v7)")
  H_PREP --> D_BUDGET{"BUNDLE + PROMPT within budget?"}
  D_BUDGET -->|"[no]"| E_BUDGET("H: fail closed: context-too-large")
  E_BUDGET --> END_ERR(((error)))
  D_BUDGET -->|"[yes]"| H_CALL("H: call model once with PROMPT -> REPLY")
  H_CALL --> M_READ("M: read PROMPT as data; judge DRAFT, not task; leaf counts only from material; never confirm invented names<br/>count six checklists; band details and tops; weakest top = min(score / weight); pick highest-impact detail in scope<br/>scope: non-changeReq top only if completely missing; else changeReq sub-attributes in turn")
  M_READ --> D_ELIG{"detail applies AND unsettled<br/>by QA / INSTRUCTIONS?"}
  D_ELIG -->|"[no]"| M_SKIP("M: drop it; next detail")
  M_SKIP -->|"[next]"| D_ELIG
  D_ELIG -->|"[yes]"| M_GAP("M: form gap; copy project facts; once spec addressed, engineering work at data/algorithms level<br/>issues = facts, assumptions = interpretations, suggestions = recommendations; one entry per gap")
  M_GAP --> D_USER{"user-settleable?"}
  D_USER -->|"[yes]"| M_Q("M: prefer question with options<br/>(at most 3); answers feed rewrite")
  D_USER -->|"[no]"| M_I("M: issue<br/>(quote, problem, suggestion)")
  M_Q --> MG_OUT{" "}
  M_I --> MG_OUT
  MG_OUT --> D_MORE{"more gaps AND limits open?<br/>issues 3 / questions 3 / assumptions 5"}
  D_MORE -->|"[yes]"| M_READ
  D_MORE -->|"[no]"| M_OUT("M: emit REPLY<br/>issues, questions, assumptions, ready<br/>ready = true only when material settles every part")
  M_OUT --> H_PERSIST("H: ground lookup options from workspace; write REVIEW + QUESTIONS<br/>return ok (reviewId, REVIEW); no score; no improved prompt")
  H_PERSIST --> END_OK(((ok)))

  classDef host fill:#dbeafe,stroke:#2563eb,color:#0f172a;
  classDef model fill:#ede9fe,stroke:#7c3aed,color:#2e1065;
  classDef decision fill:#fef9c3,stroke:#ca8a04,color:#422006;
  classDef error fill:#fee2e2,stroke:#dc2626,color:#7f1d1d;
  classDef terminal fill:#f1f5f9,stroke:#334155,color:#0f172a;
  classDef start fill:#111827,stroke:#111827,color:#ffffff;

  class H_EMPTY,H_PREP,H_CALL,H_PERSIST host;
  class M_READ,M_SKIP,M_GAP,M_Q,M_I,M_OUT model;
  class D_EMPTY,D_BUDGET,D_ELIG,D_USER,D_MORE,MG_OUT decision;
  class E_BUDGET error;
  class END_EMPTY,END_ERR,END_OK terminal;
  class START start;
```

### Data identifiers (side legend)

| Identifier | Data carried |
|---|---|
| `DRAFT` | `DeepFeedbackInput`: draftId, draft, folders, optional sessionId |
| `SESSION` | latest deep review plus question events for the draft; question state is open / answered / skipped / amended / deleted |
| `QA` | answered and skipped questions from `SESSION`; deleted excluded; amended answers carry the note |
| `INSTRUCTIONS` | project instruction files loaded only if the provider supports them and code-sharing consent is on |
| `QUICK_SCORE` | optional fresh quick score: context, changeReq, successCriterions, weighted total; absent when stale or missing |
| `BUNDLE` | ContextBundle: manifest, workspace?, session?, qa?, draft |
| `PROMPT` | DeepPrompt (deep-v7): one system message plus one user message |
| `REPLY` | ModelReply: issues, questions, assumptions, ready |
| `REVIEW` | persisted DeepReviewRecord: issues, questions, assumptions, ready?, usage, latency, promptVersion deep-v7, draftId, promptHash, contextManifest, sessionSlice?, sessionId?; never a score, never an improved prompt |
| `QUESTIONS` | one Question event per question; grounded workspace paths replace model options and set optionsFrom = workspace |

Scope clarification: the 59-entry ambiguous-noun lexicon belongs to the quick-notes rule tier (impact map R3), not to the deep review.
The deep review's disambiguation is the targeting chain shown above: target the weakest weighted top, take the highest-impact applicable unsettled detail, and never re-ask what Q&A or instructions settle.

### Strictly required contract coverage

| Contract item | Where it appears | Code and spec pointer |
|---|---|---|
| Input data | `DRAFT` identifier; `H_PREP` consumes it and optional `QUICK_SCORE` | `core/src/deepFeedback.ts` `DeepFeedbackInput`; `core/src/deepPrompt.ts` `QuickScoreInput`; spec implementation decision 9 |
| Empty draft | `D_EMPTY` `[yes]` branch writes `REVIEW` with the empty-draft question and makes no model call | `deepFeedback` `emptyDraftReview`; panel `performDeepReview` returns null earlier; features Feature 2 |
| Session and Q&A state | `SESSION` and `QA`; `H_PREP` builds `QA` from answered and skipped questions only; deleted excluded; amended answers carry the note; untouched stay open | `deepFeedback.ts` `loadDeepSession`, `latestQuestions`, `qaFrom`; `questions.ts` `withAmendmentNote`; impact map R4 |
| Instructions and context | `H_PREP` loads `INSTRUCTIONS` only if the provider supports them and code-sharing consent is on; `BUNDLE` is assembled; `D_BUDGET` guards budget and max context | `deepFeedback.ts` instruction loader, `assemble`, `exceedsBudget`, `exceedsContext`; spec implementation decision 10; impact map R4 |
| Optional quick score | `H_PREP` attaches `QUICK_SCORE` only if `promptHash` matches the draft and `RUBRIC_VERSION` is v3; `M_READ` uses it when present and judges the draft otherwise | `extension/src/panel.ts` `isFreshScore`; `core/src/deepPrompt.ts` `buildDeepPrompt`; spec implementation decision 9 |
| Prompt contract | `H_PREP` builds `PROMPT`: deep-v7 system with `ROLE`, `PROCESS` (checklists from `rubric.ts`, top bands, targeting chain, D1-D4), instructions when present, schema, `RULES`, examples; user has manifest, workspace, session, qa, quick-score and draft sections | `core/src/deepPrompt.ts`; `core/src/rubric.ts` `detailChecklists`; features Feature 2; spec implementation decisions 8, 10, 11; review amendment 6 |
| Targeting chain and concepts | `M_READ`: weakest top = lowest score/weight (25/50/25), highest-impact detail, scope rules; `D_ELIG`: applies and unsettled; `M_GAP`: copy document facts, engineering work at data-structures/algorithms level, D1 separation, one entry per gap; `D_USER`: prefer question with options; `M_Q`/`M_I`: answers feed rewrite | `core/src/deepPrompt.ts` `PROCESS`; features Feature 2 (D1-D4); spec implementation decision 8 |
| Reply shape and limits | `M_OUT` emits `REPLY` with `issues`, `questions`, `assumptions`, `ready`; `D_MORE` enforces prompt limits 3/3/5; reply parsing and validation live in `parseDeepReview` outside this diagram (issues 3, questions 20, options 3, assumptions all, quote exact substring, ready boolean, no score, no improved prompt) | `core/src/schema.ts` `DEEP_REPLY_SCHEMA`, `parseDeepReview`; `deepFeedback.ts` JSON shape check; spec implementation decision 10; plan decision D7; review amendments |
| Decision and failure guards | `D_BUDGET` `[no]` fails closed with context-too-large; the panel retries a retryable timeout once and discards a stale reply; malformed replies and aborts are host validation steps outside this diagram | `deepFeedback.ts` catch and `mapError`; `core/src/errors.ts` `isRetryable`; `panel.ts` `performDeepReview`; spec and impact map R4 |
| Grounding and persistence | `H_PERSIST` grounds lookup-question options from the workspace, writes `REVIEW` plus `QUESTIONS`, and returns `ok`; the review keeps model options and never carries a score or improved prompt | `deepFeedback.ts` `groundOptions`, `persist`; `groundedOptions.ts`; features Feature 2; spec implementation decision 10 |
| Persisted record fields | `REVIEW` carries `issues`, `questions`, `assumptions`, `ready?`, `usage`, `latency`, `promptVersion` deep-v7, `draftId`, `promptHash`, `contextManifest`, optional `sessionSlice`, optional `sessionId`, plus `id` and `ts` on append | `deepFeedback.ts` `DeepReviewRecord`, `persist`; `schema.ts` `DeepReview`; impact map R4 |
| Round-to-round state and view | `SESSION` holds question state: open, answered, skipped, amended, deleted; next round includes answered and skipped, excludes deleted and may re-ask it; the panel shows the deep view and records the study event; model `ready` is stored separately from the panel's `ready` view state | `questions.ts`; `deepFeedback.ts` `qaFrom`; `panel.ts` `submitAnswers`, `performDeepReview`; `core/src/deepView.ts`; e2e E22, E23 |
| Panel trigger guards | Before this activity: empty draft returns null, a submit in progress or aborted signal prevents the call; after it: a reply for a changed draft or aborted signal is discarded | `panel.ts` `performDeepReview`; impact map R4 |

## Pointers and boundaries

- Primary docs: `docs/plans/prompt-eval-cascade-spec.md`, `docs/plans/prompt-eval-cascade-features.md`, `docs/plans/prompt-eval-cascade-impact-maps.md`.
- Measurement evidence and residual items: `docs/plans/prompt-eval-cascade-measurement-plan.md`, `docs/reviews/prompt-eval-cascade-results.md`.
- Leaf list with definitions and ambiguous counterparts: `docs/research/cascade-attribute-collection.md`.
- Code seams: `core/src/rubric.ts` (rubric data, bands, cross-check), `core/src/schema.ts` (reply contracts and parsers), `core/src/review.ts` (quick prompt and rewriter), `core/src/deepPrompt.ts` and `core/src/deepFeedback.ts` (deep lane), `core/src/lexicon.ts` (59-entry rule lexicon), `extension/src/panel.ts` (panel trigger and send gate).
- Impact map R1 and R2 are visualised by the tree; R4 is visualised by the activity.
  R3 (lexicon) and R5 (rewriter) stay outside these two diagrams because they do not change the layered hierarchy or the deep targeting chain.
- The activity diagram is a reading of the implemented deep-v7 contract, not a runtime state machine.
  The model reasoning steps are prompt-elicited inside one call; the host steps and guards are enforced in code.
