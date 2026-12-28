# Research workbench: the user-centred Preflight study

Status: converged v2, entity symbols aligned with the paper, 2026-12-16.
Purpose: one compact register of every research item in this study, each with a calibrated classification.
Authority: `docs/research/paper-architecture.md` (v7) is the authoritative content blueprint; this workbench grounds the evidence and provenance.
Companion artefacts: `docs/USERS_REQUIREMENTS.md`, `docs/research/five-axis-literature-corpus.md`, `docs/reviews/five-axis-literature-grounding.md`, `docs/research/five-axis-ontology.md`, `docs/research/v3h-ontology.md`, `docs/research/cascade-attribute-collection.md`, `docs/research/solution-limitations.md`, `docs/reviews/prompt-eval-cascade-results.md`.
This file is the evidence and provenance register; manuscript prose lives in `docs/research/paper-section-1-introduction.md`.

## Classification legend

| Label | Meaning |
|---|---|
| `[M]` | Measured: observed in a repository measurement artefact |
| `[L]` | Literature-backed: supported by a named corpus record |
| `[S]` | Domain-standard: established domain knowledge not yet in the corpus; medium confidence; corpus verification pending |
| `[A]` | Assumption or open: unmeasured or undecided |
| `H` / `M` / `L` | Confidence: high / medium / low |
| `Target` | In the final v3 architecture: F1-F5, Delta 1-2, CR-1..CR-8 |
| `Conditional` | CR-9, CR-10: triggered only by the L2 noise gate |
| `Limitation` | Adjudicated, belongs in the paper's limitations section |
| `Out` | Out of scope by study boundary |
| `Open` | Decision node or measurement pending |
| `CS` / `GC` | Traceability: calibrates specifically / generally contributing |
| `CORROBORATED`, `BROKEN`, `UNFALSIFIABLE` | Falsification-first-audit verdict vocabulary only |

## 1. Study context and research domain localisation

Study context: a university course project with simple scientific research scope; `validate-research-gap` is not required.
Population and task scope: eight computer-science students (P0-P5, P7, P8); simple development tasks; the user is assumed to have a clear intent and goal.
Excluded from scope: goal discovery, knowledge acquisition, exact external identifier validation, clarification for long or expensive runs, and the legacy Claude Code hook MVP.
The study sits at the intersection of four scientific domains.

| # | Domain | Role in the formulation | Key records | Core vocabulary |
|---|---|---|---|---|
| D1 | Requirements Engineering for AI (RE4AI) | Frames prompts as lightweight, informal software specifications and supplies the statement-quality constructs | REC-A1, REC-A2, REC-A8, REC-A10 (plus IADT verification methods as `[S]`) | Requirement, verifiable, singular/atomic, invariant, non-goal, traceability |
| D2 | Prompt Engineering for Code Generation | Supplies the prompt-quality dimensions, context-specificity-verification triads, linting and structured repair | REC-A3, REC-A4, REC-A5, REC-A6, REC-C6, REC-C8, REC-E1, REC-E2 | Prompt quality axis, context sufficiency, prompt structure, prompt repair |
| D3 | Human-AI Interaction | Supplies opportunistic prompting, attention budgets, clarification behaviour, non-intrusiveness and over-reliance | REC-D1..REC-D8; Nguyen et al. 2024; Zamfirescu-Pereira et al. 2023; Edwards et al. 2026 | Attention cost, proactive clarification, choice overload, over-reliance, workflow synergy |
| D4 | LLM-as-a-Judge Evaluation | Supplies rubric decomposition, checklist evidence, judge reliability and agreement statistics | REC-A9, REC-B5, REC-H2, REC-H11, REC-E4..REC-E9 | Rubric, anchor, cross-check, kappa, ICC, self-consistency |

Terminology: the shared glossary is `CONTEXT.md`; one name per thing throughout.

## 2. Problem formulation (ratified 2026-12-15)

Ratified problem statement, verbatim:

> In agent-assisted software development, natural-language prompts function as lightweight software specifications. Formative interviews with eight computer-science students, supported by empirical scientific studies in prompt and requirements engineering, reveal that even when developers possess a clear intent, they struggle to translate it into a complete, well-formed specification (Nguyen et al., 2024), omit situational and repository context, and default to opportunistic trial-and-error drafting (Zamfirescu-Pereira et al., 2023). Because coding agents execute immediately and resolve ambiguity through silent assumptions (REC-D2, REC-D8), these underspecified prompts yield flawed implementations, and subsequent costly iterations, exhausting developer energy and tokens. While effective, our participants emphasised an high usage friction in currently available solutions, generating cognitive distraction, overhead, or false-positive cognitive fatigue. The scientific problem is therefore how to design a low-friction mechanism for proactive and actionable prompt quality assessment that resolves users' specification lack and rework strain without disrupting their development workflow.


Scope boundaries around the statement:

- The user is assumed to have a clear intent and goal.
- The tool does not invent unknown implementation details, discover the goal, help the user acquire missing knowledge or validate external identifiers.
- The study targets simple development tasks; clarification for long or expensive runs is out of scope.
- The legacy Claude Code hook is excluded as a legacy MVP.

## 3. Formative study, problem themes and requirements

Source: `docs/USERS_REQUIREMENTS.md`.
The table merges 16 original theme notes into 7 distinct problem themes; full participant quotes, merge map and synthesis live in the source file.

| ID | Problem theme | Participants | Requirement | Disposition |
|---|---|---|---|---|
| T1 | Underspecified goal, outcome and scope | P0, P1, P4, P5, P7, P8 | R1 Goal, outcome and scope | In scope |
| T2 | Lost, implicit or generic context | P0, P1, P3, P7, P8 | R2 Contextual grounding | In scope |
| T3 | Task-specific scope and prompt structure | P0, P1, P3, P4 | R3 Task-specific structure | In scope |
| T4 | Integration and non-intrusiveness | P0, P1, P2, P3, P5, P7, P8 | R4 Non-intrusive workflow synergy | In scope |
| T5 | Incremental work, human checkpoints and rework cost| P0, P1, P7, P8 (pre-send aspect: P7, P8) | R5 Pre-run rework cost control | Out of scope |
| T6 | Independent verification | P0, P1 | R6 Independent verification | Out of scope |
| T7 | Human comprehension and educational guidance | P0, P1, P2 | R7 Educational guidance | In scope |

Four original notes are not merged, with reasons recorded in the source file: clarifying questions (`Out`: long runs out of scope), identifier precision (`Out`: data-access conflict), model limitations (`Out`: a prompt checker cannot control adherence), accuracy (cross-cutting quality gap, not a theme).
Core design polarity: specification completeness (R1, R2, R3, R7 promise) versus workflow friction and attention cost (R4, R5).

## 4. Theoretical background

Governing tactic: `build-domain-ontology` (scope-domain, extract-concepts, type-relation, construct-hierarchy, audit-structure-consistency, detect-coverage-gap, canonicalize-entity, update-confidence-from-evidence).

### 4.1 Entities

| ID | Entity | Definition | Provenance |
|---|---|---|---|
| E1 | Developer Intent (I) | The outcome the user already knows and wants; the clear-goal assumption | Nguyen et al. 2024 `[L]` |
| E2 | Prompt Draft (D) | The natural-language artifact sent to the agent; a lightweight, informal software specification | REC-A1, REC-A2 `[L]` |
| E3 | Coding Agent (G) | The executor that acts immediately and resolves ambiguity by silent assumptions | REC-D2, REC-D8 `[L]` |
| E4 | Specification Attribute (A) | A countable, presence-checkable leaf; hierarchy leaf -> detail (6) -> top (3) -> weighted total | core/src/rubric.ts; REC-A1, REC-A9, REC-A10 `[M]` `[L]` |
| E5 | Workspace Context (C) | Instructions, design docs, `@` files, git diff, diagnostics, session context and recorded answers | REC-A4, REC-C10 `[L]` |
| E6 | Layered Specification Score (S) | The score derived from the rubric's top dimensions and weighted collective score | core/src/rubric.ts `[M]`; REC-H1, REC-H11 `[L]` |
| E7 | Disambiguation Question Set (Q) | Bounded questions that target missing or unclear specification attributes | REC-D1, REC-D5, REC-D6 `[L]` |
| E8 | Rewritten Specification (D') | The improved prompt built from the draft, recorded answers and verified context under the omit-never-invent rule | REC-A10; concepts C1-C4 `[L]` |
| E9 | User Template (T) | The user-owned structure used only to render the rewritten specification | Delta 1; CR-6; AX9 `[M]` |
| E10 | Version Snapshot Sequence (V) | The ordered raw snapshots of applied prompt versions for one task | P2; core/src/tasks.ts `[M]` |
| E11 | Attention Budget (B) | The user's finite capacity for proactive interruptions | REC-D3, REC-D5 `[L]` |
| E12 | Rework Cost (W) | The tokens, time and iterations spent correcting a mismatch between intent and implementation | REC-C4, REC-C5, REC-C6 `[L]` |

### 4.2 Typed relations

| Relation | Type | Evidence |
|---|---|---|
| I -> D | elaborates-partially | Nguyen et al. 2024; REC-A6 |
| D omits-attribute A | omits-attribute | REC-D8; REC-A10 |
| D -> G -> outcome | causes-execution | REC-C4..C6 |
| C -> A | grounds-attribute | REC-A4; REC-C10 |
| A -> S | contributes-to-score | core/src/rubric.ts; REC-A9; REC-B5 |
| Q -> D' | supplies-answered-attributes-to-rewrite | REC-D1; rewrite contract |
| Q union S -> B | consumes-attention | REC-D3; REC-D5 |
| V -> delta A | exposes-delta | P2 |
| D -> G -> W | incurs-rework-cost | REC-C4..C6; interview themes |
| T -> D' | renders-structure | Delta 1; AX9 |

### 4.3 Governing axioms (AX1-AX9)

| ID | Axiom | Statement | Backing |
|---|---|---|---|
| AX1 | Intent sovereignty | The tool elicits and restructures; it never invents a fact, file or behaviour | omit-never-invent contract; REC-D2 |
| AX2 | Material-bound grounding | An attribute counts only when the material states it; unconfirmed names are capped, never confirmed | REC-C10; concept D4 |
| AX3 | Single reading | One sentence counts once, by its dominant reading | concept K2 |
| AX4 | Stated-only conditionals | Conditional attributes count when stated; absence neither helps nor hurts | collection amendment; REC-C9 |
| AX5 | Attention conservation | No model call while typing; at most 3 questions; free tier precedes any paid call | REC-D5; P2, P3 |
| AX6 | Fidelity is not prediction | A high score certifies agreement with rubric truth, never downstream send success | REC-C2, REC-C3; validity envelope |
| AX7 | Advisory asymmetry | Silent false positives cost trust more than a saved iteration; defaults stay advisory | benchmark 46.9%; REC-B12 |
| AX8 | Obligations dominate structure | Structural scaffolds help modestly; explicit behavioural obligations carry most of the effect | REC-A10: 8.7% vs 47.2% |
| AX9 | Template sovereignty and scoring invariance | The rewrite template is a user-owned evaluation parameter; outcomes must stay identical under template reformulation and the deep reviewer never questions structure | decision 2026-12-15; CR-6 |

### 4.4 Constraints

- Statistical: alpha = 0.05 and power = 0.8 apply wherever the pre-registered design requires them.
- Budget: 2,000 tokens per instruction file, 8,000 total; at most 3 questions and 3 options; at most 20 issues; cross-check reject rate at most 0.05 to ship; latency median at most 20 s and p90 at most 30 s.
- Scope: change-requirement (simple) tasks only; no post-send verification, goal discovery, knowledge acquisition or external identifier validation; legacy hook excluded.
- Validity envelope breakpoint: any use of the score as a promise of downstream task success exits the envelope until R3 runs.

### 4.5 Derived propositions

- P-R1: Strengthening D->A coverage reduces silent assumptions in G and rework cost W; attacks R1 and R5.
- P-R2: Grounding A in C converts generic advice into project-specific advice; attacks R2.
- P-R3: Structure must fit task type; atomic bounded tasks score and execute better than bundled ones; attacks R3; bounded by L1.
- P-R4: Keeping the free tier instant and the paid tier on demand keeps assistance inside B; attacks R4.
- P-R5: Exposing delta A through V converts assessment into skill; attacks R7.

## 5. Evidence base and calibration

Corpus: 61 records (A 10, B 12, C 10, D 8, E 10, H 11) in `docs/research/five-axis-literature-corpus.md`.
Verification standard: abstract-level or landing-page verification; confidence capped at medium when only the abstract is verifiable; quotes need spot-checking before external citation.
Channel limits on record: Semantic Scholar API rate-limited every attempt; track E used the arXiv API; snowballing ran through citation tracing.

### 5.1 Grounding pass verdicts

| Cluster | Verdict |
|---|---|
| A Ontology | Mixed, leaning support; the scope axis is the weak flank |
| B Grader pathologies | Revision required; compression direction opposite to ours, re-attributed to anchor-truth under-determination |
| C Requirements to outcomes | Premise survives; validity gap exposed (judge scores track execution outcomes poorly) |
| D Clarification loops | Supported |
| E Prior art and protocol | Narrow novelty; protocol needs upgrading |
| KILL evaluation | NOT FIRED |

Three mandatory revisions: compression re-attributed (REC-B1, B3, B4); sonnet check downgraded (REC-E7); send-gate predictive validity declared unmeasured with R3 mandatory (REC-C2, REC-C3).
Structured consensus: six stable statements; four unresolved disagreements (compression attribution, outcome-versus-action phrasing, scope construct validity, gate predictive validity).

### 5.2 Falsification-first audit register

| ID | Design concept | Sharpened claim | Verdict | Disposition |
|---|---|---|---|---|
| F-a | Score-gated sending | The 0-100 score predicts send success | UNFALSIFIABLE today | Fidelity-only per AX6; outcome claim forbidden until R3 |
| F-b | Breadth non-penalty | Bundling many tasks into one prompt costs the agent nothing | BROKEN (strong form) | Limitation L1; atomicity nudge candidate |
| F-c | Granularity is free | More leaf kinds raise accuracy at no cost | BROKEN (strong form) / CORROBORATED (bounded form) | Limitation L2; CR-9/CR-10 gate |
| F-d | Structure drives outcomes | Light structure is the main quality lever | BROKEN as main lever / CORROBORATED bounded | Pair structure changes with obligation elicitation |
| F-e | Verbosity-favouritism explains the residual | Judges deflate strong drafts | BROKEN | Standing re-attribution to anchor-truth under-determination |
| F-g | Clarification loops with 1-3 questions plus ready flag | Asking beats silent guessing within an attention budget | CORROBORATED | F3; REC-D7 boundary: keep assumptions visible |
| F-h | Omit-never-invent rewrite | Omission beats placeholder fabrication for sendable prompts | CORROBORATED | F4; rewrite revalidation remains open |
| F-i | Absence-guarded lexicon notes | A note fires only when the shadowed attribute is missing | CORROBORATED | F1 |
| F-j | Two-tier separation | Free local rules plus on-demand paid calls keep cost inside the attention budget | CORROBORATED | F1-F3 architecture |
| F-k | Template configurability | User templates improve adoption without harming grading | UNFALSIFIABLE | Delta 1; probe A/B on 15 fixtures; CR-6 gate |
| F-l | Version history for learning | Inspecting applied versions improves subsequent drafts | UNFALSIFIABLE | Delta 2; probe `studyLog.firstScore` trends |
| F-m | Prompt-level context extraction refinement | Structured extraction rules raise document-grounded attributes without invented references | UNFALSIFIABLE | CR-1; probe deep-capture grounded-fact counts |

Strongly falsified (actionable): F-b, F-d, F-e, and the strong form of F-c.

### 5.3 Missing beneficial concepts from recent literature

| Concept | Record | Disposition |
|---|---|---|
| EVPI-style exit criteria | REC-D6 | CR-7 |
| Requirement-coverage validation of the rewrite | REC-D8 | Open candidate (R5 proxy) |
| Median-of-N aggregation plus agreement statistics | REC-E6, REC-E4, REC-E7, REC-E9, REC-B12 | CR-10 (conditional) |
| Outcome-label arbitration | REC-C1, REC-C2 | Open; mandatory before any gate utility claim; ticket #33 linkage |
| Criteria merging under measured coupling | REC-H5, REC-H2 | CR-9 part (conditional) |
| Disjoint label-balanced few-shot provenance | REC-B8, REC-E10 | CR-8 |
| 0-5 scale re-anchoring | REC-E9 | Open separate calibration study |
| Trained-aggregator hierarchical criteria | REC-H1 | Not adopted; risk registered |
| Doc-grounded question generation coverage | Track D gap | Open literature gap and opportunity |

### 5.4 Requirements-engineering attribute audit

| ISO/IEC/IEEE 29148 characteristic | Coverage in the enum | Verdict |
|---|---|---|
| Unambiguous | Defect side: rule lexicon; presence side: Disambiguated reference | Covered (division of labour) |
| Complete | The leaf presence enum across six details plus proof top operationalises it | Covered (structural) |
| Verifiable | successCriterions top; manual verification was uncountable | Gap repaired by CR-2; CR-4 synonyms |
| Correct | Source of truth + AX2 + target cap | Covered |
| Singular / atomic | Rule findings + Enumerated places | Partial; L1 |
| Prioritized | Priority among asks (consequents, conditional) | Covered |
| Conforming | Source of truth + instruction files | Partial (acceptable) |
| Feasible | Deliberately unplaced; REC-C10 cap carries inventiveness | Out (deliberate) |
| Necessary, Appropriate | Judgement properties; K3 | Out (deliberate) |
| Set-level consistent, traceable, modifiable | Multi-draft properties | Out (deliberate) |

Verification methods `[S]` (domain-standard, medium confidence pending corpus verification): Demonstration, Inspection, Analysis, Test; Test is counted, Analysis is partially covered by Outcome statement threshold, Demonstration and Inspection are uncountable and motivate CR-2.
Attribute candidates: related feature interactions (P0-emerged; resolved by CR-3 label reframe); decision authority (deferred); rationale (covered by Capability + Beneficiary); prior decisions and ADRs (covered by Source of truth).
Provenance task: add one corpus record for the verification methods (IEEE 1012 and systems-engineering practice) at medium confidence.

## 6. Solution architecture (target v3)

### 6.1 Features F1-F5

| ID | Feature | Summary | Classification |
|---|---|---|---|
| F1 | Instant rule tier plus lexicon | 59-entry absence-guarded ambiguous-noun lexicon; free local rules after an 800 ms pause; zero model calls while typing | Target; `[M]` `[L]` REC-D3, D5 |
| F2 | Layered quick review and gate | Three weighted tops (25/50/25), six details, count-band-verify cross-check; send gate off by default with threshold 65 | Target; `[M]` cascade results |
| F3 | Targeted deep review and grounded Q&A | Weakest-top targeting, highest-impact missing detail, at most 3 questions, ready flag, document grounding, context manifest | Target; `[M]` `[L]` |
| F4 | Single-responsibility rewriter | Context/Change/Success criterions sections, omit-never-invent, no placeholders, clear-draft bypass | Target; `[M]` `[L]` |
| F5 | Task container and session reuse | Task catalog, persistence of draft, Q&A, reviews and rewrite; Claude terminal session reuse | Target; `[M]` code |
| n/a | Leaf enum | Current: 40 leaf kinds (37 detail + 3 proof), 23 conditional; target after CR-2: 41 kinds (37 detail + 4 proof) | See discrepancy DC-1 |

### 6.2 Ratified deltas

| ID | Delta | Decision (2026-12-15) | Paired requirement |
|---|---|---|---|
| Delta 1 | Configurable rewriter prompt template | Rewriter-only; user-owned variable ground truth; deep reviewer never evaluates structure | CR-6 (AX9 gate) |
| Delta 2 | Applied-prompt version history menu | Raw text snapshots only, stored when "Use this prompt" applies | H4, R7 |
| Delta 3 | Prompt-engineering refinement for context specification | Prompt-text refinement only in deep reviewer and rewriter | CR-1 |

### 6.3 Change requirements CR-1..CR-10

| ID | Change requirement | Status | Seam and truth-data effect | Backing / binding |
|---|---|---|---|---|
| CR-1 | Context extraction refinement: attribute-to-source mapping and provenance-bound grounding | Target | deepPrompt.ts PROCESS/RULES; review.ts IMPROVE_SYSTEM; prompt text only | REC-A4, REC-C10; H2 |
| CR-2 | New proof leaf "Manual verification procedure" (4th proof leaf) with demonstration and inspection synonyms | Target | rubric.ts PROOF_LEAVES; all 15 validated proof truths re-derive | REC-A1, REC-A2, REC-A9, IADT `[S]`; H1 |
| CR-3 | Label reframe "Named cross-component consequence" -> "Related feature interaction", no new leaf | Target | rubric.ts DETAIL_LEAVES.consequents and FOOTPRINT_LABELS; no band change; examples update in lockstep | P0 context theme; H1 |
| CR-4 | BDD scenario synonyms on "Conditional behaviour with result" | Target | rubric.ts synonym list; no truth change | REC-A10, REC-C8; H1 |
| CR-5 | Leaf-usage telemetry: persist emitted labels and per-leaf distribution | Target | study-log field; feeds REC-H5 merging and dead-leaf detection | REC-H5; measurement |
| CR-6 | AX9 invariance gate for Delta 1: template-reformulation probe and never-question-structure RULES line | Target | eval harness; deepPrompt.ts RULES | AX9; Delta 1; H2 row |
| CR-7 | EVPI-style exit criteria: stop when latest fresh quick score reaches a threshold (default 65); retain 3-question ceiling | Target | deepPrompt.ts PROCESS; extension settings; cuts questions 1.5-2.7x, coverage +7-39% | REC-D6; H3 |
| CR-8 | Disjoint label-balanced few-shot provenance: regenerate rewriter and quick examples from a disjoint corpus; seam-test disjointness assertion | Target | review.ts examples; prompt seam tests | REC-B8, REC-E10; R7; H2 row |
| CR-9 | Counting and identification enhancement: span-anchored labels, coupled-leaf merging (9 watch-list pairs), outcome-anchored context-band recalibration | Conditional (gate H-N1) | Reply schema label+quote; count only span-verified labels; merges change leaf counts; largest truth re-derivation | REC-B5 (+0.45), REC-A9, REC-H5, REC-H2; parseIssues span-verify precedent |
| CR-10 | Median-of-N aggregation plus agreement statistics: median-of-3 parallel calls, at least 2 valid; per-top median stays step-5; spread and agreement share tag; ICC(2,1) and kappa in eval lane | Conditional (gate H-N2) | weightedTotal unchanged; parallel required (sequential breaches 20 s guardrail); cost ~0.0012 -> ~0.0037 USD per gate refresh | REC-B12, REC-E4, REC-E6, REC-E7, REC-E9 |

Version discipline: one RUBRIC_VERSION bump covers CR-2, CR-3 and CR-4; CR-9 is its own larger bump and truth re-derivation.
Gate ordering: run CR-9 first, then re-measure before CR-10, so tripled cost never pays for variance already ablated at the source.

### 6.4 M:N traceability matrix (F1-F5 to R1-R5, R7)

| Feature | R1 Goal | R2 Context | R3 Task structure | R4 Synergy | R5 Rework cost | R7 Learning |
|---|---|---|---|---|---|---|
| F1 Rule tier + lexicon | CS | - | CS | CS | CS | GC |
| F2 Quick review + gate | CS | GC | CS | GC | GC | GC |
| F3 Deep review + Q&A | CS | CS | GC | GC | CS | GC |
| F4 Rewriter | CS | GC | GC | GC | GC | GC |
| F5 Task container + reuse | - | CS | - | CS | GC | - |

CR-level bindings: CR-1, CR-8 and Delta 1 with CR-6 sit under H2; CR-2..CR-5 sit under H1; CR-7 under H3; CR-9 and CR-10 serve the L2 gate and H1/H3 reliability.

### 6.5 RQ-aligned subsystems

- Subsystem 1 (Assessment rubric and rule tier; instantiates H1 and H3): F1, F2, CR-2, CR-3, CR-4, CR-5.
- Subsystem 2 (Context-seeded deep disambiguation and EVPI exit; instantiates H1, H2 and H3): F3, CR-1, CR-7, CR-8.
- Subsystem 3 (Configurable rewriting and version-history learning; instantiates H2 and H4): F4, Delta 1, Delta 2, CR-6.

## 7. Candidate solution hypotheses and research questions

Epistemic rule (blueprint D10): Section 1 states mechanism-level hypotheses and research questions; Section 3 maps them to features and measures.
H1 to H3 derive from literature mechanisms, while the formative interviews define the user problem and scope.
H4 is exploratory and follows a participant request for educational feedback; the available evidence does not establish a causal version-history learning effect.
No composite H0 is retained because it combines outcomes that require separate tests.

| ID | Hypothesis | Evidence status | Requirements |
|---|---|---|---|
| H1 | Structured assessment of A, paired with targeted questions in Q, increases relevant attribute coverage in D' compared with D | Directional candidate | R1, R3, R5 |
| H2 | Adding verified Workspace Context C to feedback and rewriting increases correct project facts in D' compared with equivalent assistance without C; unsupported identifiers should not increase | Directional candidate | R2 |
| H3 | Attention-bounded assistance reduces false-positive interruptions and question volume compared with less selective assistance; measure time and adoption | Directional candidate | R4, R5 |
| H4 | Greater inspection of Version Snapshot Sequence V is associated with better recognition of omitted attributes and higher coverage in later unassisted drafts D | Exploratory; associative unless controlled | R7 |

| ID | Research question | Tests | Requirements |
|---|---|---|---|
| RQ1 | Specification completeness and grounding: how do structured attribute assessment and verified Workspace Context C affect attribute coverage and factual grounding in Rewritten Specification D'? | H1, H2 | R1, R2, R3 |
| RQ2 | Workflow synergy and signal-to-noise: how does selective pre-send assistance affect false alarms, question burden, review time and adoption? | H3 | R4, R5 |
| RQ3 | Retrospective learning: is inspection of Version Snapshot Sequence V associated with better recognition of omissions and higher attribute coverage in later unassisted Prompt Drafts D? | H4 | R7 |

Template invariance is a separate design probe, not an efficacy hypothesis.
Changes to User Template T must not change Layered Specification Score S or Disambiguation Question Set Q.

## 8. Operationalisation and measurement mapping

Alpha = 0.05 and power = 0.8 apply wherever the pre-registered design requires them; the table binds RQ and H claims to the target v3 mechanisms.

| Claim -> RQ | Instantiating v3 mechanisms | Independent variable | Dependent variable and metric | Track and decision rule |
|---|---|---|---|---|
| H1 -> RQ1 | Leaf rubric (CR-2..CR-5), targeted deep review, omit-never-invent rewriter (F4) | Assistance mode (unassisted draft vs assisted final prompt; prompt-technique ablations) | Relevant-attribute coverage against human ground truth; score fidelity for S as a separate measure | Track A & Track B; apply the pre-registered directional test and separate fidelity gate |
| H2 -> RQ1 | Context extraction (CR-1), disjoint few-shot provenance (CR-8), configurable rewriter (Delta 1) | Context seeding on vs off | Verified workspace facts in D'; unsupported identifier rate | Track A & Track B; test the increase in verified facts and report unsupported identifiers |
| H3 -> RQ2 | 59-entry absence-guarded lexicon (F1), EVPI quick-score exit threshold (CR-7) | Lexicon guard vs unguarded baseline; EVPI exit vs fixed 3-question cap | Rule false-positive rate; questions per session; draftMs overhead; bypass rate; intrusiveness rating | Track A & Track B; falsified if false-positive rate >= 46.9% baseline or bypass rate > pre-registered ceiling |
| H4 -> RQ3 | Raw-snapshot version history menu on "Use this prompt" (Delta 2) | Sequential task index and version-history inspection frequency | Unassisted initial draft coverage; post-task attribute recognition accuracy | Track B; estimate associations and avoid causal claims without controls for practice, task difficulty and self-selection |
| Design probe -> RQ1 | Template invariance probe (CR-6) | User Template T variants | Invariance of Layered Specification Score S and question set Q | Track A; fail the contract if either output changes with T |

## 9. Limitations and the L2 noise gate

L1 Breadth non-penalty (scope dissolved into invariants and consequences): ACCEPT as limitation, with wording conditions (frame against outcome-facing claims; fidelity keeps the AX6 fence; state the unmeasured delegation counter-argument).
Strongest attack A2: construct invalidity for outcome-facing readings (score rises with enumerated asks while agent success falls with scope, REC-A7).
Critical assumption AS1: score-optimal prompts coincide with outcome-optimal prompts (contradicted by REC-A7).
Unresolved dissent: delegation-as-substitute survives at 0.25 until measured. Confidence in outcome safety: 0.40 -> 0.10.

L2 Granularity paid in run-to-run stability, not in median accuracy (enum extension versus v3h's ~15 kinds): ACCEPT as limitation, with wording conditions (state that median accuracy held and the falsification gate passed; attribution stays associative because the enum shipped with prompt and example changes).
Strongest attack B1: registered complexity-agreement risk materialised (spread 1.3 -> 3.4; context over-count on 7 of 15 cases; proof top 1.00 -> 0.87).
Critical assumptions AS5 (judge capacity scales with enum size) and AS6 (medians protect the gate).
Counterweight E5: auditability gain (label-to-band drift within one step on at least 99% of runs). Confidence "free" form: 0.55 -> 0.15; net utility open at 0.50.

Untested attack surface: no cross-model replication (REC-E7 caution); no enum ablation; no atomicity ablation.

Noise gate (after CR-1..CR-8; factual-ground-truth suite; 3 identical single-run quick calls per case):

| ID | Hypothesis | Remedy |
|---|---|---|
| H-N1 | Rubric defect: counting and identification mechanism produces unstable labels and over-counts | CR-9 |
| H-N2 | Protocol property: single-run consumption of a noisy judge is the defect | CR-10 |
| H-N3 | Fixture artefact: documented clause-fragment fixture class, not a rubric defect | None; carried fixture fix |

Draft trigger thresholds (to be pre-registered in the measurement plan): single-run accuracy below 0.90 on any top triggers CR-9; verdict flip rate above 0.15 across 3 runs triggers CR-10; context over-count on more than one third of cases or flags above 0.50 supports CR-9; reject rate above 0.05 re-opens the ship gate.

## 10. Decision log and open nodes

Locked decisions (owner, 2026-12-15 and 2026-12-16):

1. Legacy Claude Code hook excluded as MVP; clear-goal assumption; simple-task scope; long-run clarification excluded (in scope notes).
2. 16 original notes merged into 7 themes; four notes unmerged: clarifying questions, identifier precision, model limitations, accuracy.
3. Four scientific domains localised; ratified problem statement.
4. Delta 1 rewriter-only template; Delta 2 raw-snapshot version history; Delta 3 prompt-text refinement only.
5. CR-2 new proof leaf (not synonym); CR-3 label reframe no new leaf; CR-4 BDD synonyms.
6. CR-7 EVPI exit stop signal is a quick-review-score threshold (default 65); CR-8 disjoint few-shot provenance.
7. L1 and L2 adjudicated as limitations; noise gate registered; CR-9 before CR-10 when both trigger.
8. Hypotheses and RQs at mechanism level in the Introduction (blueprint D8 and MCV-5), bound to mechanisms in Section 3.5.

Open nodes: ODN-1 counterbalancing design; ODN-2 cross-LLM benchmark role; ODN-3 online N and tasks per participant; ODN-4 whether the L2 noise gate runs inside the paper timeline.
Open research items: requirement-coverage validation (REC-D8) candidate; 0-5 scale re-anchoring study (REC-E9); outcome-label arbitration (R3, ticket #33); verification-methods corpus record; EVPI threshold default (65) confirmation; pre-registration of gate thresholds.

## 11. Discrepancies against paper-architecture.md

- DC-1 (leaf count): `paper-architecture.md` line 78 and line 90 state "40 leaf attributes"/"40-leaf rubric" including CR-2. Current enum has 40 leaf kinds (37 detail + 3 proof); CR-2 adds a 4th proof leaf, so the target v3 has 41 leaf kinds (37 + 4). The workbench records 41 for target v3; the blueprint needs the count updated.
- DC-2 (Section 1.4 precision): the earlier answer selected "Target architecture (with CR-1..8)" for the hypotheses and research questions, while blueprint D8/MCV-5 requires mechanism-level statements in Section 1.4 with binding to target mechanisms in Section 3.5. The workbench follows the blueprint two-tier rule and treats the target architecture as the evaluated system bound in Section 3.5. If feature-level wording in Section 1.4 was intended, MCV-5 must be revised.
