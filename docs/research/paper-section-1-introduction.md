# Section 1: Introduction and related work

Status: revised manuscript draft, 2026-12-16.
Source: `docs/research/paper-section-1-introduction-review.md`.
Blueprint: `docs/research/paper-architecture.md`, Decisions D9 and D10.
Citation note: `REC` identifiers are internal corpus pointers, not final references.
Full-text checks and final citation formatting remain pending.

## 1. Introduction and related work

### 1.1 Problem, scope and objective

Developers increasingly ask coding agents to change software from natural-language prompts.
A prompt is not a formal specification, but the agent uses it to choose code changes and expected checks.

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

Appendix A (TBC) holds the detailed definitions, relations and axioms.

Developers may know the change they want, yet a Prompt Draft ($D$) can express only part of their Developer Intent ($I$).
Some drafts omit a task-relevant Specification Attribute ($A$), leaving the Coding Agent ($G$) to fill the gap.
Research describes prompt writing as opportunistic, with developers revising as they work rather than specifying every detail upfront (Zamfirescu-Pereira et al., 2023; Nguyen et al., 2024; Edwards et al., 2026).

When a Prompt Draft ($D$) leaves a requirement unstated, a Coding Agent ($G$) may infer it instead of asking.
One study found that silent guesses covered 41.1 percent of omitted requirements (`REC-D8`).
The same study found that underspecified prompts were twice as likely to regress after a model or prompt change.
Code models also comply with invalid package references rather than correcting them (`REC-C10`).
These results describe risks in agent behaviour; they do not show that the Layered Specification Score ($S$) predicts successful code.

Formative interviews with eight computer science students (`P0` to `P5`, `P7`, `P8`) found similar problems.
Participants described missing context, unclear task boundaries and repeated work after agents made wrong assumptions.
These corrections added Rework Cost ($W$) in time, iterations and tokens.
P8 put it plainly: “It just took assumptions on how things should be and these assumptions then didn’t match.”
Participants also wanted guidance that fit their existing workflow and did not slow simple tasks.
P2 asked for help identifying which prompt details to change, motivating an exploratory question about learning.
That request does not show that reviewing prior versions will improve later prompts.

The study concerns simple feature-change tasks where the developer already has a clear goal.
It excludes goal discovery, acquisition of unknown implementation details, external identifier validation, clarification for long or expensive runs, and post-send code verification.
The legacy Claude Code hook is outside the solution assessment.
We aim to design and evaluate a pre-send aid that improves prompt specification without exceeding the developer Attention Budget ($B$).
The study evaluates prompt quality, not code correctness or agent success.

### 1.2 Theoretical background and related work

Requirements engineering gives a basis for judging natural-language specifications.
ISO/IEC/IEEE 29148 and Wiegers and Beatty emphasise completeness, unambiguity, singularity and verifiability (`REC-A1`, `REC-A2`).
Evidence suggests that stated behaviour matters more than formatting alone.
One code-generation study found that lightweight structure reduced hidden-test failures by 8.7 percent (`REC-A10`).
Explicit behavioural obligations reduced them by 47.2 percent.
The study also reported 66.1 percent fewer invariant violations.

Scope also matters.
Requirements engineering treats atomicity as a constraint (`REC-A8`), and one coding-agent benchmark found fewer solved tasks as task breadth increased across all 12 evaluated models (`REC-A7`).
This finding cautions against treating the number of specified attributes as a measure of task suitability.

Prompt-engineering studies link Context, Specificity and Verification to code-generation prompts (`REC-A4`).
Explicit input-output contracts and tests can improve task performance (`REC-C7`, `REC-C8`), while overly specific constraints can have diminishing returns (`REC-C9`).
Models also respond strongly to wording changes (`REC-A6`) and may follow invalid references (`REC-C10`).
Prior work includes PEEM's prompt-quality metrics and PromptDoctor's prompt linting and repair (`REC-E1`, `REC-E2`).
Our literature search did not identify a study of repository-grounded, pre-send feedback for coding-agent prompts.
This is a bounded search finding, not a claim that no such tool exists.

Human-AI interaction research explains why proactive help must remain selective.
Clarifying questions can reduce ambiguity, but unnecessary questions consume attention (`REC-D1`, `REC-D3`).
One study found that a one-to-three-question limit reduced attention costs while retaining most task reward (`REC-D5`).
An EVPI-based stopping rule also reduced question volume while increasing specification coverage (`REC-D6`).
However, users who receive clarification may inspect the resulting answer less carefully (`REC-D7`).
These findings support testing bounded assistance, not assuming that more questions always help.

LLM-as-a-judge research supports attribute-level checklists, but also sets limits on their use.
One study reported higher evaluator agreement for traceable checklist items (`REC-B5`), and other work found benefits over holistic scoring (`REC-A9`).
Finer taxonomies can reduce judge accuracy: one study reported a drop from 0.66 to 0.42 when it expanded a taxonomy from four classes to 27 (`REC-H6`).
Judge scores also vary across runs and models (`REC-B12`, `REC-E7`).
Most importantly, agreement with attribute-level truth does not establish that a score predicts code success (`REC-C2`, `REC-C3`).
We therefore separate score fidelity from downstream outcome claims.

Together, this work motivates a pre-send assessment that checks stated attributes, uses project evidence carefully and limits interruptions.
It does not establish that any particular interface or scoring rubric will improve agent outcomes.

### 1.3 Candidate solution hypotheses and research questions

The literature motivates H1 to H3 as intervention mechanisms, not as specific interface features.
One participant's request for educational feedback motivates exploratory H4, but it does not establish a learning effect.
The formative interviews define the problem and scope; they do not test the hypotheses.
Section 3 maps each mechanism to Preflight, and Section 4 evaluates it.

- **H1, attribute assessment**: Structured assessment of Specification Attributes ($A$), paired with targeted questions in the Disambiguation Question Set ($Q$), will increase relevant attribute coverage in the Rewritten Specification ($D'$) compared with the original Prompt Draft ($D$).
- **H2, workspace grounding**: Adding verified Workspace Context ($C$) to feedback and rewriting will increase correct project facts in the Rewritten Specification ($D'$) compared with otherwise equivalent assistance without $C$.
  It should not increase unsupported identifiers.
- **H3, selective assistance**: Attention-bounded assistance will reduce false-positive interruptions and question volume compared with less selective assistance.
  The evaluation will also measure effects on review time and adoption within the Attention Budget ($B$).
- **H4, retrospective learning, exploratory**: Greater inspection of the Version Snapshot Sequence ($V$) will be associated with better recognition of omitted Specification Attributes ($A$) and higher coverage in later unassisted Prompt Drafts ($D$).
  Without a suitable control for task practice and self-selection, any observed relationship will remain associative.

The User Template ($T$) is a user-owned formatting choice, not a scoring criterion.
We will test whether the Layered Specification Score ($S$) and Disambiguation Question Set ($Q$) remain invariant when $T$ changes.
This is a design-invariance probe, not a separate efficacy hypothesis.

We ask three research questions:

- **RQ1, specification completeness and grounding**: How do structured attribute assessment and verified Workspace Context ($C$) affect attribute coverage and factual grounding in the Rewritten Specification ($D'$)?
- **RQ2, workflow synergy and signal-to-noise**: How does selective pre-send assistance affect false alarms, question burden, review time and adoption?
- **RQ3, retrospective learning**: Is inspection of the Version Snapshot Sequence ($V$) associated with better recognition of omissions and higher attribute coverage in later unassisted Prompt Drafts ($D$)?

RQ1 covers H1 and H2, RQ2 covers H3, and RQ3 covers exploratory H4.
The Layered Specification Score ($S$) will be compared with factual attribute ground truth, not treated as a proxy for code success.

### 1.4 Contributions and paper structure

This paper makes three contributions.

1. It reports a formative study of eight computer science students and derives seven problem themes and six in-scope pre-send requirements (`R1` to `R5`, `R7`).
2. It presents Prompt Preflight, a pre-send specification aid with a layered rubric, local rules, context-grounded review, configurable rewriting and prompt-version history.
3. It specifies an evaluation plan that pairs offline prompt and multi-LLM benchmarks with an online user study, and defines the limits of each evidence stream.

Section 2 reports the formative study and requirements.
Section 3 describes the system design and maps the hypotheses to measures.
Section 4 presents the offline and online evaluations.
Section 5 discusses results, limitations and validity.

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
