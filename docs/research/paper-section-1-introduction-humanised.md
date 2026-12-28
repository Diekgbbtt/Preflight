# Section 1: Introduction and related work

Status: humanised editorial copy, 2026-12-16.
Source: `docs/research/paper-section-1-introduction.md`.
Blueprint: `docs/research/paper-architecture.md`, Decisions D9 and D10.
Citation note: `REC` identifiers are internal corpus pointers, not final references.
Full-text checks and final citation formatting remain pending.

## 1. Introduction and related work

### 1.1 Problem, scope and objective

A coding agent can begin changing files from a short natural-language request.
That request has to carry the developer's intent, even when nobody has written a formal specification.

Table 1 defines the twelve symbols used throughout this section, following the shared research ontology.

| Symbol | Entity |
|---|---|
| $I$ | Developer Intent |
| $D$ | Prompt Draft |
| $G$ | Coding Agent |
| $A$ | Specification Attribute |
| $C$ | Workspace Context |
| $S$ | Layered Specification Score |
| $Q$ | Disambiguation Question Set |
| $D'$ | Rewritten Specification |
| $T$ | User Template |
| $V$ | Version Snapshot Sequence |
| $B$ | Attention Budget |
| $W$ | Rework Cost |

Appendix A (TBC) holds the full definitions, relations and axioms.

A developer may know the change they want, but the Prompt Draft ($D$) often leaves part of the Developer Intent ($I$) unstated.
The gap may concern a Specification Attribute ($A$), so the Coding Agent ($G$) has to infer what the developer meant.
Developers also tend to draft as they work, rather than settle every detail first (Zamfirescu-Pereira et al., 2023; Nguyen et al., 2024; Edwards et al., 2026).

That gap has a cost.
One study found that silent guesses covered only 41.1 percent of omitted requirements (`REC-D8`).
It also found that underspecified prompts were twice as likely to regress after a model or prompt change.
Code models may follow an invalid package reference instead of correcting it (`REC-C10`).
These findings describe risks; they do not prove that the Layered Specification Score ($S$) predicts working code.

Eight computer science students described the same pattern in our formative interviews (`P0` to `P5`, `P7`, `P8`).
They spoke about lost context, vague boundaries and iterations spent repairing assumptions.
Those repairs cost time and tokens, which we call Rework Cost ($W$).
P8 recalled: “It just took assumptions on how things should be and these assumptions then didn’t match.”
They also wanted prompt help that would not slow a simple task.
P2 asked for feedback on what to change in a prompt, which gives us a reason to examine learning.
It does not show that a version menu will teach anyone.

We study simple feature changes where the developer already knows the goal.
We do not study goal discovery, missing technical knowledge, external identifier checks, long-task clarification or post-send code verification.
The legacy Claude Code hook is not part of this assessment.
Our aim is to improve the prompt before it reaches the agent, without spending more of the developer's Attention Budget ($B$) than the task warrants.
We assess prompts, not the code that an agent later produces.

### 1.2 Theoretical background and related work

Requirements engineering gives us a practical test: is the request complete, clear, singular and verifiable? (`REC-A1`, `REC-A2`).
In one code-generation study, light formatting reduced hidden-test failures by 8.7 percent.
Explicit behavioural obligations reduced them by 47.2 percent (`REC-A10`).
The gap between those results favours content over formatting in that study.

Scope matters too.
Requirements practice treats atomicity as a constraint (`REC-A8`).
In one coding-agent benchmark, all 12 evaluated models solved fewer tasks as scope grew (`REC-A7`).
A score that counts stated details can still reward a prompt that asks for too much at once.

Prompt-engineering work connects code-generation quality to Context, Specificity and Verification (`REC-A4`).
Input-output examples and tests can help (`REC-C7`, `REC-C8`), but piling on constraints can have diminishing returns (`REC-C9`).
Models react to small wording changes (`REC-A6`) and sometimes accept invalid package references (`REC-C10`).
PEEM proposes prompt-quality metrics, and PromptDoctor lints and repairs developer prompts (`REC-E1`, `REC-E2`).
Our search did not find a study of repository-grounded, pre-send feedback for coding-agent prompts.
That is a gap in our search, not proof that no such tool exists.

The human-AI interaction evidence points in both directions.
A good question can stop an agent from guessing, but an unnecessary one costs attention (`REC-D1`, `REC-D3`).
Studies support short question budgets and stopping when another answer adds little (`REC-D5`, `REC-D6`).
Clarification can also make users less likely to scrutinise the answer they receive (`REC-D7`).
So we test selective help rather than assume that more help is better.

Checklist-based judging can make a score easier to inspect (`REC-A9`, `REC-B5`).
Finer labels can also make a judge less accurate: one study fell from 0.66 accuracy at four classes to 0.42 at 27 (`REC-H6`).
Scores shift across runs and models (`REC-B12`, `REC-E7`).
They also align poorly with execution results in some code studies (`REC-C2`, `REC-C3`).
We therefore treat agreement with attribute truth as measurement fidelity, not as evidence of code success.

The literature supports checking prompt content, grounding advice in evidence and limiting interruptions.
It does not tell us that a particular Preflight interface will improve agent outcomes.

### 1.3 Candidate solution hypotheses and research questions

The literature motivates H1 to H3 as intervention types, not screen layouts.
P2's request for prompt feedback motivates exploratory H4, but it does not show that version history teaches.
Section 3 maps the hypotheses to Preflight features, and Section 4 describes the tests.

- **H1, attribute assessment**: Structured feedback on Specification Attributes ($A$), with targeted questions in $Q$, will increase relevant attribute coverage in Rewritten Specification ($D'$) compared with the original Prompt Draft ($D$).
- **H2, workspace grounding**: Adding verified Workspace Context ($C$) to feedback and rewriting will increase correct project facts in $D'$, compared with otherwise similar help without $C$.
  Unsupported identifiers should not increase.
- **H3, selective assistance**: Selective help within the Attention Budget ($B$) will reduce false alarms and question volume compared with less selective help.
  We will also measure review time and adoption.
- **H4, retrospective learning, exploratory**: Greater inspection of Version Snapshot Sequence ($V$) will be associated with better recognition of omitted Specification Attributes ($A$) and higher coverage in later unassisted Prompt Drafts ($D$).
  Without controls for practice and self-selection, any such pattern is an association, not a causal effect.

The User Template ($T$) belongs to the developer.
Changing $T$ must not change the Layered Specification Score ($S$) or Disambiguation Question Set ($Q$).
We test that as a design invariant, not as evidence that the assistance works.

These questions guide the evaluation:

- **RQ1, specification completeness and grounding**: How do structured attribute checks and verified Workspace Context ($C$) change coverage and factual grounding in Rewritten Specification ($D'$)?
- **RQ2, workflow synergy and signal-to-noise**: What happens to false alarms, question burden, review time and adoption when assistance becomes more selective?
- **RQ3, retrospective learning**: Is inspecting $V$ associated with better detection of omissions and higher attribute coverage in later, unassisted Prompt Drafts ($D$)?

RQ1 covers H1 and H2, RQ2 covers H3, and RQ3 covers exploratory H4.
We compare $S$ with factual attribute labels, never with downstream code success.

### 1.4 Contributions and paper structure

This paper contributes in three ways:

1. A formative account of eight students' experiences, including seven problem themes and six in-scope pre-send requirements (`R1` to `R5`, `R7`).
2. The Prompt Preflight design, which combines a layered rubric, local rules, context-grounded review, configurable rewriting and prompt-version history.
3. An evaluation plan that pairs offline prompt and multi-LLM benchmarks with an online user study, and states the limits of each.

Section 2 reports the interviews and requirements.
Section 3 describes the system and links its features to the hypotheses.
Section 4 covers the offline and online evaluations.
Section 5 discusses the findings, limitations and validity.

## Appendix A (TBC): Full domain ontology and governing axioms

Status: working appendix; move after Section 5 in the assembled paper and verify relations and source provenance.
This appendix retains the formal detail removed from the Introduction.

### A.1 Entities

| Symbol | Entity | Formal definition in the specification lifecycle | Primary domain provenance |
|---|---|---|---|
| $I$ | Developer Intent | The clear mental model of the desired software change held by the developer before prompting | HAI; scope assumption |
| $D$ | Prompt Draft | The initial natural-language text authored by the developer to instruct the coding agent | PE4Code; `FeatureRequestDraft` |
| $G$ | Coding Agent | The autonomous language-model system that executes code changes from the submitted prompt | SE and agentic coding (`REC-C1`) |
| $A$ | Specification Attribute | A countable, decidable semantic property of a software change across context, change obligations and verification | RE4AI (`REC-A1`, `REC-A9`, `REC-B5`) |
| $C$ | Workspace Context | Verified repository artefacts, including instruction files, design documents, referenced code, diffs, diagnostics and session history | PE4Code (`REC-A4`, `REC-C10`) |
| $S$ | Layered Specification Score | The evaluation vector that maps detected attributes to detail bands, top dimensions and a weighted gate total | LLM-as-a-judge (`REC-H1`, `REC-H11`) |
| $Q$ | Disambiguation Question Set | A bounded set of targeted questions and explicit assumptions that address missing attributes | HAI (`REC-D1`, `REC-D5`, `REC-D6`) |
| $D'$ | Rewritten Specification | A revised prompt formed from the initial draft, developer answers to $Q$, and verified workspace context $C$ | PE4Code (`REC-A10`, `REC-C8`) |
| $T$ | User Template | The developer-configured structure and section order used only to render $D'$ | RE4AI (`REC-A10`); user-sovereignty decision |
| $V$ | Version Snapshot Sequence | The ordered history of raw draft and rewrite snapshots $(D_1, D_2, \dots, D_k)$ captured for one task | HAI and scaffolded learning |
| $B$ | Attention Budget | The cognitive load, interaction steps and time a developer will spend before bypassing assistance | HAI (`REC-D3`, `REC-D5`) |
| $W$ | Rework Cost | The tokens, time and iterations spent correcting a mismatch between the intended and implemented change | Agentic coding (`REC-C4`, `REC-C5`, `REC-C6`); formative interviews |

### A.2 Typed relations

- **`elaborates-partially` ($D \rightarrow I$)**: A Prompt Draft ($D$) expresses only part of the Developer Intent ($I$), leaving assumptions unstated.
- **`omits-attribute` ($D \rightarrow A$)**: A Prompt Draft ($D$) lacks one or more Specification Attributes ($A$), which can lead the Coding Agent ($G$) to guess (`REC-D2`, `REC-D8`).
- **`causes-execution` ($D \rightarrow G \rightarrow outcome$)**: The Coding Agent ($G$) executes the Prompt Draft ($D$), producing a downstream outcome (`REC-C4`, `REC-C5`, `REC-C6`).
- **`grounds-attribute` ($C \rightarrow A$)**: Workspace Context ($C$) supplies evidence for an attribute used in a question ($Q$) or rewritten specification ($D'$) (`REC-C10`).
- **`contributes-to-score` ($A \rightarrow S$)**: The Layered Specification Score ($S$) reflects detected Specification Attributes ($A$) through the rubric's aggregation rules (`REC-A9`, `REC-B5`).
- **`supplies-answers-to-rewrite` ($Q \rightarrow D'$)**: Developer answers to questions in $Q$ provide content for the Rewritten Specification ($D'$) (`REC-D1`; rewrite contract).
- **`renders-structure` ($T \rightarrow D'$)**: The User Template ($T$) controls the structure used to render $D'$, not its assessment (`AX9`).
- **`consumes-attention` ($Q \cup S \rightarrow B$)**: Questions, score inspection and surfaced feedback consume the developer's Attention Budget ($B$) (`REC-D3`, `REC-D5`).
- **`exposes-delta` ($V \rightarrow A$)**: Comparing snapshots in $V$ shows which attributes were added or which ambiguous phrases were removed.
- **`incurs-rework-cost` ($D \rightarrow G \rightarrow W$)**: When omissions in $D$ lead the Coding Agent ($G$) to produce a mismatched change, corrective iterations add Rework Cost ($W$) (`REC-C4`, `REC-C5`, `REC-C6`).

### A.3 Governing axioms

- **AX1, specification completeness**: Explicit behavioural obligations, target bounds and verification criteria can reduce coding-agent failures more than surface formatting (`REC-A8`, `REC-A10`, `REC-C8`).
- **AX2, checklist decomposition**: Countable, presence-checked attributes can improve evaluator agreement and auditability over holistic ratings (`REC-A9`, `REC-B5`, `REC-E5`).
- **AX3, deterministic aggregation**: The judge should identify attributes without producing reasoning traces; deterministic code should calculate bands and totals (`REC-B7`, `REC-H2`, `REC-H11`).
- **AX4, attention-bounded clarification**: Clarification should use a small question budget and a stopping rule that avoids low-value interruptions (`REC-D3`, `REC-D5`, `REC-D6`).
- **AX5, grounded rewriting**: Questions and rewrites should use verified workspace evidence and developer input, and should omit unknown details rather than invent them (`REC-C10`, `REC-D8`).
- **AX6, fidelity is not prediction**: Agreement between the score ($S$) and attribute ground truth measures fidelity, not prediction of downstream execution outcomes (`REC-C1`, `REC-C2`, `REC-C3`).
- **AX7, granularity and stability**: More leaf attributes can improve diagnostic detail while increasing single-run variation (`REC-B12`, `REC-H3`, `REC-H6`).
- **AX8, scope and breadth**: More attributes in a bundled prompt do not mean the task is easier for an agent; solve rates can fall as task breadth grows (`REC-A7`, `REC-A8`).
- **AX9, template sovereignty**: The User Template ($T$) controls only the rendering of $D'$; the score ($S$) and question set ($Q$) must not change when $T$ changes (`REC-A10`).

### A.4 Review status

The entity identifiers now match `docs/research/research-workbench.md`.
The appendix remains provisional until the evidence sources and relation definitions receive final review.
