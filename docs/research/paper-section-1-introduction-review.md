# Section 1: Introduction, theoretical background and solution hypotheses

Status: manuscript draft, Section 1 complete, 2026-12-16.
Blueprint alignment: docs/research/paper-architecture.md (v5, Decision D8).
Style: Australian English, one full sentence per physical line, zero contractions, zero em dashes, domain-ontology vocabulary throughout.

## 1. Introduction & Related Work

### 1.1 Problem

Modern software development increasingly delegates code authoring to autonomous coding agents that execute directly on natural-language instructions.
In this paradigm, a developer Draft ($D$) is not a conversational query; it functions as an executable, lightweight software specification that governs the solution architecture, code artifacts changes, and quality verifications.
Despite possessing a clear Developer Intent ($I$) for a bounded software change, developers routinely produce a Draft ($D$) that only partially elaborates that intent and omits critical Specification Attributes ($A$).
Empirical studies of human-AI interaction demonstrate that developers draft prompts opportunistically, leaning toward rapid trial-and-error iteration over upfront specification rigor (Zamfirescu-Pereira et al., 2023; Nguyen et al., 2024; Edwards et al., 2026).
This intent-to-specification translation gap triggers a predictable failure cascade during agentic execution.
When a Draft ($D$) omits an essential Specification Attribute ($A$) spanning context, change technicalities or verification criterions, the downstream Coding Agent ($G$) silently guesses the missing specification details(`REC-D2`, `REC-D3`), succeeding on only 41.1 percent of unspecified requirements (`REC-D8`) and hallucinating plausible but non-existent package or symbol identifiers (`REC-C10`). Moreover, silent guessing yields flawed implementations that fail hidden verification tests (`REC-A10`) and forces developers into expensive, token-heavy rework loops (`REC-C4`, `REC-C5`, `REC-C6`).
Our formative interview study with eight computer science developers (`P0` to `P5`, `P7`, `P8`), detailed in Section 2, confirms that this failure cascade dominates everyday agent-assisted coding.
Participants reported that underspecified goals, lost workspace context and unbounded task scope repeatedly caused coding agents to make false assumptions.
At the same time, participants rejected heavyweight pre-send interventions that interrupt deep thinking, demand excessive reading or impose rigid structure on simple tasks.

Our overarching research objective is to design, formalise and empirically evaluate a pre-send specification architecture that resolves the tension between specification completeness, unambiguity and workflow friction for simple development tasks that address specifically feature change requests.

### 1.2 Theoretical background
[overly extensive? should I cut outHAI and LLM as judge?]
Resolving the tension between specification completeness and workflow synergy requires synthesising confirming and falsifying evidence across four intersecting research domains: Requirements Engineering for AI (RE4AI), Prompt Engineering for Code Generation, Human-AI Interaction (HAI), and Automated LLM-as-a-Judge Evaluation.

First, Requirements Engineering for AI establishes the structural properties that make a natural-language specification decidable and safe for autonomous implementation.
Classical requirements standards, specifically ISO/IEC/IEEE 29148 (`REC-A1`) and Wiegers and Beatty (`REC-A2`), define statement-level quality through unambiguity, completeness, singularity and finite verifiability.
Recent empirical work on LLM code generation proves that these properties carry unequal weight in practice: Onagh and Nayebi (`REC-A10`) demonstrate that while surface structural formatting reduces hidden-test failures by only 8.7 percent, stating explicit behavioural obligations such as invariants, negative requirements, tie-breaking rules and edge cases reduces failures by 47.2 percent and cuts invariant violations by 66.1 percent.

Second, Prompt Engineering for Code Generation links these requirements constructs to concrete prompt components and linguistic constraints.
Stage-based empirical analyses of developer pull requests operationalise effective code-generation prompts as a triad of Context, Specificity and Verification, while revealing that language models systematically underscore missing context during self-annotation (`REC-A4`).
Across hidden test suites, explicit input-output contracts, stepwise work orders and verifiable test cases measurably increase pass rates (`REC-A3`, `REC-C7`, `REC-C8`), whereas overly rigid system constraints yield diminishing returns (`REC-C9`).
Furthermore, code-generating models exhibit extreme sensitivity to minor phrasing variations (`REC-A6`) and comply with unverified or hallucinated symbol references rather than correcting them (`REC-C10`).
Prior prompt-engineering tools such as PEEM (`REC-E1`), PromptDoctor (`REC-E2`) and pre-deployment evaluation harnesses (`REC-E3`, `REC-E4`) demonstrate that structured rubrics and automated linting can detect prompt defects, but none couple workspace-grounded disambiguation with an in-IDE pre-send workflow for coding agents.

Third, Human-AI Interaction explains why developers resist upfront specification and defines the ergonomic bounds of proactive assistance.
Because developers treat prompting as opportunistic trial-and-error (`REC-D4`, Zamfirescu-Pereira et al., 2023), uninvited or verbose assistance degrades workflow synergy.
Proactive disambiguation research proves that selective clarifying questions outperform silent guessing (`REC-D1`, `REC-D2`, `REC-D3`), yet every unnecessary question incurs a measurable user-attention penalty (`REC-D3`).
Zhang et al. (`REC-D5`) establish that restricting proactive agents to between one and three targeted questions reduces user attention cost by 36 to 73 percent while retaining 86 to 94 percent of downstream task reward.
Moreover, uncertainty-guided stopping criteria based on the Expected Value of Perfect Information (EVPI) reduce question volume by 1.5 to 2.7 times while improving specification coverage by 7 to 39 percent (`REC-D6`).
Critically, HAI studies also expose an over-reliance hazard: when an assistant asks clarifying questions, users report higher satisfaction but scrutinise the resulting output less carefully, accepting more flawed artefacts unchanged (`REC-D7`).

Fourth, Automated LLM-as-a-Judge Evaluation governs how an assistant can reliably measure specification completeness under real-time latency constraints.
Holistic Likert ratings by language-model judges suffer from top-scale compression, verbosity bias, position bias and severe run-to-run instability (`REC-B1`, `REC-B2`, `REC-B3`, `REC-B4`, `REC-B12`).
Decomposing evaluation rubrics into traceable, decidable binary checklists increases inter-evaluator agreement by 0.45 (`REC-B5`) and consistently outperforms holistic reward models (`REC-A9`, `REC-H8`).
[TO REVIEW - LEAVE AS-IS]
[<limitations directly in the introduction>]
However, falsification-first evaluation literature exposes three sharp boundaries on rubric design.
First, language models fail at arithmetic aggregation (`REC-H2`, `REC-H11`), and adding Chain-of-Thought reasoning traces to pattern-based counting tasks actively degrades judge accuracy across model scales (`REC-B7`).
Second, rubric complexity obeys a granularity paradox: expanding a taxonomy from four classes to 27 classes collapses judge accuracy from 0.66 to 0.42 (`REC-H6`), and entangled criteria couple behaviourally unless pruned or merged (`REC-H3`, `REC-H4`, `REC-H5`, `REC-H7`, `REC-H10`).
Third, few-shot judge examples introduce directional in-context label bias (`REC-B8`, `REC-E10`), judge swaps alter system rankings (`REC-E7`, `REC-B9`, `REC-B10`, `REC-B11`), and LLM-judge scores correlate weakly with downstream execution test pass rates (`REC-C2`, `REC-C3`), necessitating deterministic aggregation and agreement statistics (`REC-E5`, `REC-E6`, `REC-E8`, `REC-E9`).
[TO REVIEW - LEAVE AS-IS]
[should the previous part feature a more extensive description of the problems that emrged from users interviews, such that hypothesis would be grounded on the problems emispheres? H4 nad defect]

### Research Questions

By grounding out inquiry in the ontology established by the research domain, we can derive formulations of principalised candidated solution hypothesis.
We formulate a global null hypothesis ($H_0$) and four mechanism-level alternative hypotheses ($H_1$ to $H_4$):

- **$H_0$ Null Hypothesis**: Pre-send checklist-grounded assessment, workspace-context-seeded disambiguation, attention-budgeted gating and retrospective version-snapshot inspection produce no statistically significant improvement in prompt specification completeness, contextual grounding, workflow synergy or subsequent unassisted drafting quality compared to unassisted prompting or unguarded baselines ($\alpha = 0.05$).
- **$H_1$ Attribute Rubric Assessment & Targeted Disambiguation**:
Modelling a Prompt Draft ($D$) as a decomposed hierarchy of relaxable Specification Attributes ($A$), inducing a latent Specification Score for each of the 3 top dimensions with a weighted union algorithm, and iteratively targeting with disambiguation questions ($Q$) the lowest-scoring dimension, significantly increases the completeness and unambiguity of the resulting Rewritten Specification ($D'$) over the initial Draft ($D$), while maintaining an accurate latent score fidelity wrt a factual attribute ground truth.
- **$H_2$ (Workspace Context Grounding & Template Invariance)**: Seeding disambiguation ($Q$) and single-responsibility rewriting ($D'$) with structured extraction over verified Workspace Context ($C$) significantly increases the incorporation of accurate codebase facts, while keeping the Layered Specification Score ($S$) fidelity invariant across distinct User Templates ($T$).
- **$H_3$ (Attention-Budgeted Workflow Synergy)**: Gating instant lexicon warnings by attribute-absence guards and terminating deep disambiguation via an EVPI-style quick-score threshold significantly reduces false-positive interruption noise and question volume, preserving low-friction workflow synergy within the developer Attention Budget ($B$).
- **$H_4$ (Retrospective Delta Learning)**: Exposing a versioned snapshot sequence ($V$) of raw draft prompts that were additively improved, enables developers to identify recurring omitted Specification Attributes ($A$) and ambiguous phrasing. Yielding a positive learning experience.

To evaluate these four hypotheses without drifting into overly abstract theory or overly narrow UI implementation details, we translate $H_1$ to $H_4$ into three mechanism-level Research Questions ($RQ_1$ to $RQ_3$):

- **$RQ_1$ (Specification Completeness, Fidelity & Contextual Grounding - evaluates $H_1, H_2$)**: To what extent does a two-tier pre-send cascade combining a decomposed checklist rubric, weakest-dimension disambiguation and workspace-context-seeded rewriting improve prompt specification completeness and factual repository grounding while preserving grader fidelity and template scoring invariance across language models?
- **$RQ_2$ (Workflow Synergy & Signal-to-Noise Ratio - evaluates $H_3$)**: How effectively do attribute-absence lexicon guards and EVPI-based disambiguation stopping criteria minimise false-positive warnings, question volume and time-to-send overhead while sustaining developer adoption within an active coding workflow?
- **$RQ_3$ (Retrospective Scaffolded Learning - evaluates $H_4$)**: Does inspecting raw prompt progressions within an applied Version Snapshot Sequence ($V$) enable developers to recognise specification defects and improve the quality of their initial unassisted Prompt Drafts ($D$) over subsequent tasks?

### 1.5 Summary of contributions

This paper makes four tightly coupled contributions to requirements-aware prompt engineering and human-AI software development:


1. **Formative User Study**: We report a qualitative interview study with eight computer science developers that surfaces seven empirical problem themes, and triangulates them against recent literature findings. Followed by a formalisation of the core design polarity between specification completeness and workflow friction (Section 2).
2. **Prompt Preflight**: We design and implement a specification assistant featuring a 40-leaf, three-layers hierarchical rubric with deterministic cross-checking, a 59-entry absence-guarded ambiguous-noun lexicon, workspace-context-seeded disambiguation with EVPI-style budget, a template-configurable factual rewriter, and a prompt versions history (Section 3).
4. **Empirical Evaluation**: We design and carry out a dual-track evaluation combining offline prompt-engineering and multi-LLM benchmarks with an online users study (Section 4).
