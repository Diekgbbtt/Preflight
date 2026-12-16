# Paper architecture: the user-centred Preflight study

Status: blueprint v7, introduction revised and ontology aligned across research artefacts, 2026-12-16.
Method: dare -> construct-argument-map, audit-explanatory-compression, design-experiment, audit-study-validity, map-validity-envelope.
Purpose: the micro-semantic composition of the scientific paper, its argument graph, and the preliminary methodology risk register.
Each full sentence stands on its own line.

## Decisions

Append-only. Earlier events are never edited.

| # | Date | Decision | Reason |
|---|---|---|---|
| D1 | 2026-12-16 | Narrative order: Formative Study (Section 3) -> System Design (Section 4) -> Evaluation (Section 5) | User requirements must visibly drive the architecture |
| D2 | 2026-12-16 | Evaluation scope: dual track, offline benchmarks on prompt-engineering techniques and different LLMs, plus the online user study | Owner decision; the two tracks answer different hypotheses |
| D3 | 2026-12-16 | System Design presents only the final v3 architecture with CR-1 to CR-8; the v2 and v3h history stays in design rationale and limitations | Earned-simplicity audit: evolution is rationale, not narrative |
| D4 | 2026-12-16 | The blueprint is persisted with a footer risk register | Owner instruction to persist the map and track risks |
| D5 | 2026-12-16 | Methodology-attribute amendment: the audit lacked the validity taxonomy, so micro-sections for study design, preregistration, ethics and threats to validity were added, and a preliminary risk register was attached | Owner claim that the adversarial review overlooked fundamental methodology attributes |
| D6 | 2026-12-16 | Epistemic-order restructuring (v3): the Introduction now carries only the problem statement, study motivation and high-level research objective (North Star); the Operationalised Research Questions (RQ1 to RQ3) and Solution Hypotheses (H1 to H4) are co-located in Section 4.5 after Theoretical Background (Section 2), Formative Requirements (Section 3) and System Design (Sections 4.1 to 4.4) | Stating specific RQs in the Introduction before the theoretical background, elicited requirements and solution mechanisms exist forces either premature undefined terminology or vague RQs disconnected from H1 to H4 |
| D7 | 2026-12-16 | Epistemic-order correction (v4): Section 2 merges theoretical background and related work and ends with candidate solution hypotheses H1 to H4. Section 4 operationalises H1 to H4 and derives RQ1 to RQ3. Section 1 keeps only the problem, objective and contributions. Section 4 no longer restates the hypotheses as new claims. D7 supersedes the D6 placement of hypotheses | Hypotheses derive from theory and literature mechanisms before design. RQs need design context to become measurable. One canonical definition of each claim prevents semantic drift |
| D8 | 2026-12-16 | Full blueprint convergence (v5): merge Introduction and Theoretical Background into Section 1. Derive mechanism-level Solution Hypotheses H1 to H4 and Research Questions RQ1 to RQ3 in Section 1.4. Remove the split Section 2 and remove the duplicate RQ and hypothesis block from Section 3 (formerly Section 4). Replace Section 3.5 with a strict Operationalisation and Measurement Mapping table that binds RQ1 to RQ3 and H1 to H4 to concrete v3 system mechanisms, IVs, DVs and alpha 0.05 gates. D8 supersedes D6 and D7 | Eliminates the legacy six-section split, resolves ODN-5, prevents two-place claim duplication, and enforces a strict deductive chain: Literature Theory -> Solution Hypotheses and RQs -> Formative Requirements -> System Instantiation and Operationalisation -> Dual-Track Evaluation |
| D9 | 2026-12-16 | Introduction revision (v6): retain a compact paper-local entity key in Section 1.1, move the full entity definitions, typed relations and AX1 to AX9 to Appendix A (TBC), place H1 to H4 and RQ1 to RQ3 in Section 1.3, and place contributions in Section 1.4. Keep concise HAI and LLM-as-a-judge evidence because these domains ground the attention and measurement claims. Treat H4 as exploratory, test template invariance as a separate design probe, and omit the composite H0. D9 supersedes D8 on Section 1 content while retaining the five-section paper flow | The reviewed draft prioritises a shorter introduction. A composite null combines distinct outcomes, template invariance is a design contract rather than an efficacy hypothesis, and current evidence does not support a causal version-history learning claim |
| D10 | 2026-12-16 | Ontology identifier alignment (v7): align `research-workbench.md`, Appendix A and the Section 1 key to the reviewed mapping: I, D, G, A, C (Workspace Context), S (Layered Specification Score), Q, D-prime, T (User Template), V, B and W (Rework Cost). Add W to the paper key and ontology, and retain Trust as an unlabelled outcome rather than an entity. D10 resolves ODN-6 and MCV-8 | The user selected the reviewed mapping as authoritative. One symbol set prevents C, S and T from changing meaning across the workbench, paper and appendix |

## Argument graph

| Section | Atomic claim | Tactic lineage | Provenance artefacts |
|---|---|---|---|
| Abstract | The paper contributes an empirically grounded, adversarially audited pre-send specification aid | audit-explanatory-compression | all below |
| 1 Introduction and related work | Prompts act as lightweight specifications. Literature and formative evidence motivate the problem, scope, candidate mechanisms H1 to H4 and RQ1 to RQ3. A compact symbol key keeps ontology language consistent | synthesize-literature-evidence, formulate-hypotheses | docs/research/paper-section-1-introduction.md; problem-formulation checkpoints 1 to 3; the 61-record corpus |
| 2 Formative user study and requirements (N=8) | Seven user problem themes and six in-scope pre-send requirements (R1 to R5, R7) emerge from interviews, illustrating user needs and scoping the design | drill-root-causes, problem-reframing | docs/USERS_REQUIREMENTS.md |
| 3 System design and experimental operationalisation | The final v3 cascade maps CR-1 to CR-8 to R1 to R5 and R7 via an M:N trace, then instantiates H1 to H4 and RQ1 to RQ3 as measurable IVs, DVs and alpha 0.05 gates | map-ablation-components, design-experiment | code seams; docs/plans/prompt-eval-cascade-*.md |
| 4A Dual-track evaluation: offline benchmarks | Grader fidelity, cross-LLM stability and prompt-engineering ablations hold under pre-registered gates | design-experiment (ablation, comparison) | docs/reviews/prompt-eval-cascade-results.md, truth files |
| 4B Dual-track evaluation: online user study | Specification gain, workflow synergy and retrospective learning hold in a human-subjects study | design-experiment (comparison) | extension/src/studyLog.ts, studyEvents.ts |
| 5 Discussion, threats to validity and limitations | Two adjudicated limitations and a four-part validity envelope fence the claims | adversarial-deliberation, map-validity-envelope | docs/research/solution-limitations.md |
| Appendix A (TBC) | Formal entity definitions, typed relations and nine axioms preserve the inspectable domain model without crowding the Introduction | build-domain-ontology | docs/research/paper-section-1-introduction.md; docs/research/research-workbench.md; docs/research/five-axis-ontology.md; docs/research/v3h-ontology.md |

## Section blueprint

### Title and abstract
One context sentence: prompts to coding agents act as lightweight software specifications.
One problem and theory sentence: the ratified problem statement joining the translation gap, opportunistic drafting and the workflow-synergy constraint, grounded in a four-domain theoretical model.
One method sentence: mechanism-level solution hypotheses (H1 to H4) and formative user interviews (N=8) drove the design of Prompt Preflight.
One evaluation sentence: offline prompt-engineering and multi-LLM benchmarks plus an online user study evaluate RQ1 to RQ3.
One limitation sentence: two adjudicated limitations and a formal validity envelope fence the conclusions.

### 1 Introduction and related work
1.1 Problem, scope and objective.
Frames coding-agent prompts as lightweight specifications and previews the interview themes without presenting them as hypothesis tests.
States the simple feature-change scope, the clear-intent assumption, the exclusions and the shared notation key for I, D, G, A, C, S, Q, D-prime, T, V, B and W.
The detailed entity definitions, relations and axioms appear in Appendix A (TBC).
1.2 Theoretical background and related work.
Keeps the four domains but compresses them to the evidence needed for the problem: requirements quality and explicit obligations, prompt context and verification, attention-bounded interaction, and judge fidelity limits.
The review must retain both supporting and falsifying evidence, and must not claim that prompt scores predict code success.
1.3 Candidate solution hypotheses and research questions.
States H1 to H3 as mechanism-level, directional hypotheses and H4 as exploratory because the current evidence does not establish a causal version-history learning effect.
States RQ1 for H1 and H2, RQ2 for H3, and RQ3 for H4.
Treats template invariance as a separate design probe, not as an efficacy hypothesis.
Omits the composite H0 because it combines distinct outcomes that require separate tests.
1.4 Contributions and paper structure.
Lists the formative user study, the Preflight design, and the dual-track evaluation without claiming results that remain pending.

Appendix A (TBC, after Section 5): Full domain ontology and governing axioms.
Retains the full entity definitions, typed relations and axioms AX1 to AX9.
The notation mapping aligns with `docs/research/research-workbench.md` under D10.
Trust remains a cross-cutting outcome and does not receive an entity symbol.

### 2 Formative user study and requirements (N=8)
2.1 Interview methodology, scope and ethics.
Describes the eight computer science participants (P0 to P5, P7, P8), the simple development task scope, and the clear-intent assumption.
Details the thematic analysis procedure, second-coder agreement, informed consent and participant anonymisation.
2.2 Seven emerged problem themes and literature triangulation.
Presents the merged seven-theme table with verbatim participant quotes and maps each theme back to the Section 1.2 literature mechanisms.
Establishes the scope boundary separating the six in-scope pre-send specification themes from out-of-scope post-send execution themes such as R6 (Independent Verification).
2.3 Elicited requirements and the core design polarity.
Formalises the six target requirements: R1 (Goal, outcome and scope), R2 (Contextual grounding), R3 (Task-specific structure), R4 (Non-intrusive workflow synergy), R5 (Pre-run rework cost control) and R7 (Educational guidance).
States the productive design polarity between Specification Completeness (R1, R2, R3) and Workflow Friction (R4, R5) that the system architecture must resolve.

### 3 System design and experimental operationalisation
3.1 Architectural overview and M:N requirement traceability.
Presents the two-tier cascade workflow figure and the M:N backward-reflection matrix mapping features (F1 to F5 and CR-1 to CR-8) to requirements (R1 to R5, R7) as Calibrates Specifically (CS) or Generally Contributing (GC), organised into three RQ-aligned subsystems.
3.2 Subsystem 1 (Assessment rubric and rule tier, instantiating H1 and H3).
Details the final v3 hierarchy: three weighted tops (context 25 percent, changeReq 50 percent, successCriterions 25 percent), six middle details, and 40 leaf attributes including CR-2 (Manual verification procedure), CR-3 (Related feature interaction), CR-4 (BDD scenario synonyms) and CR-5 (Leaf-usage telemetry).
Covers the deterministic parser count cross-check and the 59-entry absence-guarded ambiguous-noun lexicon (F1).
3.3 Subsystem 2 (Context-seeded deep disambiguation and EVPI exit, instantiating H1, H2 and H3).
Details the weakest-top targeting chain, CR-1 prompt-engineered context extraction over project instructions, project docs, referenced files, git diff, diagnostics and session slices, CR-7 EVPI-style quick-score threshold exit retaining the three-question ceiling, and CR-8 disjoint label-balanced few-shot provenance.
3.4 Subsystem 3 (Configurable rewriting and version-history learning, instantiating H2 and H4).
Details the single-responsibility omit-never-invent rewriter (F4), Delta 1 rewriter-only configurable template governed by the CR-6 AX9 scoring-invariance rule, and Delta 2 raw-snapshot version history menu recorded on "Use this prompt".
3.5 Experimental operationalisation: binding H1 to H4 and RQ1 to RQ3 to system metrics.
Does not restate new hypotheses or research questions.
Presents the canonical H-to-RQ-to-Mechanism Operationalisation Matrix that binds each Section 1.3 claim to its Section 3 mechanism, independent variable, dependent variable, empirical track and alpha 0.05 falsification gate:

| Hypothesis & RQ | Instantiating v3 mechanisms | Independent variable (IV) | Dependent variable (DV) & metric | Evaluation track & falsification gate (alpha = 0.05) |
|---|---|---|---|---|
| H1 -> RQ1 (Completeness) | Leaf rubric (CR-2..5), targeted deep review, omit-never-invent rewriter (F4) | Assistance mode (unassisted draft vs. assisted final prompt; prompt-technique ablations) | Relevant-attribute coverage against human ground truth; score fidelity for S as a separate measure | Track A (5.1.2, 5.1.3) & Track B (5.2.2); apply the pre-registered directional test and separate fidelity gate |
| H2 -> RQ1 (Contextual grounding) | Context extraction (CR-1), disjoint few-shot provenance (CR-8), configurable rewriter (Delta 1) | Context seeding on vs. off | Verified workspace facts in the rewrite; unsupported identifier rate | Track A (5.1.3) & Track B (5.2.2); template invariance under CR-6 is a separate design probe, not an H2 efficacy result |
| H3 -> RQ2 (Workflow synergy) | 59-entry absence-guarded lexicon (F1), EVPI quick-score exit threshold (CR-7) | Lexicon guard vs. unguarded baseline; EVPI exit vs. fixed 3-question cap | Rule false-positive rate; questions asked per session; draftMs overhead; bypass rate; intrusiveness rating | Track A (5.1.3) & Track B (5.2.3); falsified if false-positive rate >= 46.9 percent baseline or bypass rate > pre-registered ceiling |
| H4 -> RQ3 (Exploratory learning) | Raw-snapshot version history menu on "Use this prompt" (Delta 2) | Sequential task index and version-history inspection frequency | Unassisted initial draft score trajectory; post-task attribute recognition accuracy | Track B (5.2.4); report association unless the design controls practice, task difficulty and self-selection |

### 4 Dual-track empirical evaluation
4.0 Study design, preregistration and ethics.
Defines the dual-track experimental design, counterbalancing protocol, a priori power analysis, pre-registered thresholds and stopping rules, informed consent, anonymisation and data retention.
4.1 Track A: offline prompt-engineering and multi-LLM benchmarks.
4.1.1 Benchmark design, fixtures and LLM grid: the 15-case t0 suite, 8 multi-step trajectories, and the SWE-bench and agent-prompt rules benchmark evaluated across multiple LLM families and sizes as graders and rewriters (REC-E7), plus the L2 noise-gate execution and disposition (CR-9, CR-10 or close).
4.1.2 Grader fidelity and cross-LLM stability (RQ1): per-top correctness against factual ground truth, cross-check reject and flag rates, and cross-LLM agreement (Cohen kappa, ICC(2,1), REC-E9, REC-B12).
4.1.3 Prompt-engineering technique ablations (RQ1, RQ2): CR-1 context extraction grounding and zero-hallucination check (H2), CR-6 AX9 template invariance probe, CR-7 EVPI stop-signal efficiency (H3), CR-8 disjoint few-shot provenance, and F1 rule-lexicon false-positive reduction against the 46.9 percent baseline (H3).
4.2 Track B: online user-centred study.
4.2.1 Participants, tasks and protocol: course participants completing difficulty-balanced simple change tasks under counterbalanced conditions; telemetry via studyLog.ts (firstScore, finalScore, draftMs, quickReviews, deepReviews, usedImprovedPrompt, version-menu interactions, token and cost logs).
4.2.2 Specification improvement in human drafts (RQ1 -> H1, H2): paired pre- versus post-assistance specification scores and leaf-attribute gains on participant prompts.
4.2.3 Workflow synergy and ergonomics (RQ2 -> H3): time-to-send overhead, tool adoption versus bypass rates, question count under EVPI exit, and post-task usability and intrusiveness ratings.
4.2.4 Retrospective learning via version history (RQ3 -> H4): version-history menu usage, qualitative accuracy in identifying removed bad attributes and added good attributes, and longitudinal growth in unassisted initial draft scores (firstScore) across sequential tasks.

### 5 Discussion, threats to validity and conclusion
5.1 Resolving the completeness-versus-synergy polarity.
Synthesises Track A and Track B findings to show how absence-guarded rules, EVPI-gated disambiguation and configurable rewriting reconcile specification completeness (REC-A10) with attention budgets (REC-D5).
5.2 Threats to validity.
Audits construct, internal, external and statistical-conclusion validity against the footer risk register.
5.3 Adjudicated solution limitations.
Presents L1 (Breadth non-penalty in the specification score, fenced by AX6 and the unmeasured delegation counter-hypothesis) and L2 (Enum granularity paid in single-run stability rather than median accuracy, alongside the L2 noise-gate outcome and label-to-band auditability).
5.4 Conclusion and future work.
Summarises the contributions and states three concrete next steps: downstream execution-outcome arbitration (R3), automated requirement-coverage validation of rewrites (REC-D8), and post-send independent verification (R6).

## Footer: methodology risk register (preliminary)

Scope note.
The study content is not yet produced, so this register is a preliminary assessment, not a verdict.
Per the audit-study-validity gate, no overall confidence score is emitted without domain-level evidence.
The register uses the standard empirical-SE taxonomy: construct validity, internal validity, external validity, statistical conclusion validity, reliability and reproducibility, and ethics.

### Construct validity

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MCV-1 | Rubric circularity | Score gains measured by the instrument that produced the scores | Score against the factual ground-truth suite; independent adjudicator re-scoring per REC-E8 and the R10 direction | Open; depends on Track A authoring |
| MCV-2 | Fidelity read as outcome utility | High scores claimed as better send outcomes without R3 | The AX6 fence; outcome claims forbidden until R3 runs | Fenced by design |
| MCV-3 | Novelty and Hawthorne effects | First-week enthusiasm inflates perceived usefulness and adoption | Counterbalanced exposure, a washout task, delayed post-ratings | Open; ties to ODN-1 |
| MCV-4 | Learning confounded by task familiarity | firstScore growth may reflect practice, not H4 learning | Difficulty-balanced task sets; a no-tool control condition for later tasks | Open; ties to ODN-1 and ODN-3 |
| MCV-5 | Solution-to-RQ semantic gap | Section 1.3 claims can drift too abstract or name final interface features too early | State hypotheses and RQs at mechanism level in Section 1.3; bind each to features and measures in Section 3.5; keep template invariance as a separate probe | Fenced in v6 draft; review before preregistration |
| MCV-6 | Post-hoc requirement-to-hypothesis retrofit | Section 2 follows the candidate hypotheses in the paper, which could make interviews appear selected to confirm them | State that H1 to H3 derive from literature; the formative interviews establish the user problem and scope; identify H4 as exploratory and motivated by the reported request for educational guidance | Open; enforce in Sections 1.1, 1.3 and 2.2 |
| MCV-7 | Unsupported learning mechanism | The current evidence supports a request for educational guidance, but does not show that raw version snapshots improve later drafts | Keep H4 exploratory; distinguish recognition accuracy from later draft quality; control task practice and self-selection before making causal claims | Open; learning-specific literature and design review required |
| MCV-8 | Ontology identifier collision | Earlier workbench and paper drafts assigned different meanings to C, S and T, and the reviewed draft added Q | Align the workbench and appendix to the reviewed mapping; retain W for Rework Cost and leave Trust unlabelled | Resolved by D10 |

### Internal validity

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MIV-1 | Order and carry-over effects | Task-order learning contaminates within-subjects gains | Counterbalancing by Latin-square task order | Decision node ODN-1 |
| MIV-2 | Selection bias | Course volunteers skew toward prompt enthusiasts | Report demographics and prior agent use; scope claims accordingly | Open |
| MIV-3 | Experimenter and demand bias | The tool author runs the study; participants please the researcher | Scripted protocol; blind coding of qualitative answers; pre-registered analysis | Open |
| MIV-4 | Instrument drift mid-study | A RUBRIC_VERSION or prompt bump changes the outcome measure | Freeze versions for the study window or stratify results by the recorded rubricVersion and promptVersion fields | Open; the study log already records both |
| MIV-5 | Provider and environment variation | Different participant accounts, quotas and CLI versions change behaviour | Capture provider, model and settings in the log; report as covariates | Open |

### External validity

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MEV-1 | Population scope | Students and simple change tasks only | Scope the claims to novices and simple tasks; state it in the abstract | Fenced by scope |
| MEV-2 | Task-domain narrowness | One codebase or course task set | Diversify task sources where feasible; disclose the corpus | Open |
| MEV-3 | Provider and IDE coupling | Findings may be Claude Code and VS Code specific | Disclose the coupling; note the Codex provider parity | Fenced by disclosure |
| MEV-4 | Benchmark stimulus mismatch | SWE-bench reports are not agent prompts; fixtures are synthetic | Re-measure the lexicon on agent-written prompts; label fixture-derived rates as such | Open; carried from the 46.9 percent caveat |

### Statistical conclusion validity

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MSC-1 | Underpowered comparison | Small course N against the claimed effects | A priori power analysis at alpha 0.05, power 0.8; N is a decision node | Decision node ODN-3 |
| MSC-2 | Multiplicity | Many metrics across H1 to H4 inflate family-wise error | Pre-register a small primary-outcome set; Holm correction for secondaries | Open |
| MSC-3 | Non-normal paired outcomes | Score deltas are bounded integers | Wilcoxon signed-rank for paired non-normal data; effect sizes and Wilson intervals reported | Open; method pre-registered before observing data |
| MSC-4 | Qualitative coder bias | One coder themes the interviews and free-text answers | Second independent coder; report agreement | Open; ties to 2.1 |

### Reliability and reproducibility

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MRL-1 | Judge nondeterminism | Bimodal collapse and 3.4 spread make single runs unstable | State the reproducibility level as conceptual; report medians plus agreement statistics; the L2 gate disposes CR-9 or CR-10 | Open; ties to the L2 gate |
| MRL-2 | Incomplete artefact capture | Model, CLI, prompt and rubric versions and settings vary across runs | Publish the anonymised study logs; the log already records rubricVersion, promptVersion, provider and model | Open |
| MRL-3 | Missing preregistration | Thresholds chosen after seeing results would invalidate the gates | Pre-register thresholds and the analysis plan in the measurement plan before any run; log deviations | Open; standing discipline |

### Ethics and consent

| ID | Risk | Concretised mechanism | Preliminary mitigation | Status |
|---|---|---|---|---|
| MET-1 | Data consent for prompts and code | Study logs store drafts, scores and possibly code context | Informed consent naming the stored fields; participant-ID anonymisation; retention and deletion policy | Open |
| MET-2 | Coercion in a course setting | Participation perceived as grade-relevant | Voluntary opt-in; explicit no-grade-impact statement; instructor decoupling | Open |
| MET-3 | Privacy of code context | Deep review may transmit code after consent | Apply the shipped redaction policy to study artefacts or exclude code fields from publication | Open; the consent record already gates code sharing in the product |

### Open decision nodes carried from the architecture review

| ID | Node | Why it matters |
|---|---|---|
| ODN-1 | Counterbalancing design for the online study | Decides MIV-1, MCV-3 and MCV-4 simultaneously |
| ODN-2 | Cross-LLM benchmark role: graders and rewriters, or downstream agents, or both | Decides the Track A LLM grid, the REC-E7 interaction claim and cost |
| ODN-3 | Online study N and tasks per participant | Feeds MSC-1 and MEV-1 |
| ODN-4 | Whether the L2 noise gate runs inside the paper timeline | Decides whether CR-9 or CR-10 results appear in Track A or move to future work |
| ODN-5 | Evidence needed to promote H4 from exploratory to confirmatory | Current interviews support a learning need, not a causal version-history effect |

## Untested surface

The register is preliminary: no study content exists yet, so no domain judgment is final.
The footer risks were surfaced by reviewing the architecture against the validity taxonomy, not by observing study data.
Every open item above must be resolved or disclosed in Section 5.2 before submission.
