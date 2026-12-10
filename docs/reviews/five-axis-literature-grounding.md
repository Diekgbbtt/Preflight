---
artifact: research-grounding
version: "1.0"
created: 2026-12-08
status: completed
---

# Literature grounding: the five-axis rubric against published research

Companion to docs/reviews/five-axis-experiment.md.

Question: does published research on LLM-as-judge evaluation and on prompt and requirements engineering for LLM code generation support, contradict, or revise the five-axis rubric's claims?

Corpus: 50 verified records in docs/research/five-axis-literature-corpus.md.

Method discipline (DARE): pre-registered research question and ontology before reading; five parallel acquisition tracks with falsification-first mandates; explicit screening and saturation gates; KILL evaluation before synthesis.

## Summary of verdicts

| Cluster | Verdict | One-line reading |
|---|---|---|
| A Ontology | Mixed, leaning support | Context axis and countable anchors are literature-backed; the scope construct has no rubric-level precedent and breadth is empirically costly |
| B Grader pathologies | Revision required | The documented compression direction is the opposite of ours; our residual is best read as anchor under-determination, not a known judge pathology |
| C Requirements to outcomes | Premise survives, validity gap exposed | Prompt/task features do predict agent outcomes, but LLM-judge scores track execution outcomes poorly |
| D Clarification loops | Supported | Question-asking beats silent guessing; our 2-3 question budget sits at the published optimum |
| E Prior art and protocol | Narrow novelty; protocol needs upgrading | Close artifacts exist in other domains; absolute 0-100 scoring needs agreement statistics alongside |
| KILL evaluation | Not fired | Three contradictions found; all accommodations survive; three mandatory revisions recorded |

## How the corpus was built

Five tracks (A ontology, B judge bias, C outcomes, D clarification, E prior art) ran in parallel with identical discipline.

Each track hunted refuting sources before supportive ones and reported absence as evidence.

Screening rule: a source enters the corpus only with an explicit, citable finding bearing on a named claim; topical matches were excluded.

Saturation gates: every track reports a saturation statement; four tracks reached saturation, one track's novelty question is bounded by channel limits.

Channel limits, disclosed: the Semantic Scholar API rate-limited every attempt, so snowballing ran through search-engine citation tracing rather than API citation walks.

Track E's web search channel returned no results and used the arXiv API instead, so product discovery beyond verified artifacts (promptfoo, PromptDoctor, PEEM) is incomplete.

Verification is abstract-level; quotes should be spot-checked against full texts before external citation.

## Cluster verdicts with the load-bearing records

### A Ontology: mixed, leaning support

Context is a first-class, separately-scored prompt-quality dimension in the literature.

REC-A4 operationalizes prompt structure as exactly Context, Specificity, Verification, the closest published mirror of our context, target, successCriterions triad, and independently documents that "Context is systematically under-scored by the LLM".

REC-A3's meta-analysis places our decomposition inside a 21-property, six-dimension framework.

Countable anchors are the winning design in the evaluation literature: REC-B5 shows checklist decomposition lifts judge agreement by 0.45; REC-A9 (Apple RLCF, NeurIPS 2025) shows per-item decidable criteria beat holistic reward models.

The scope axis is the weak flank.

REC-A7 shows outcome-level breadth costliness: all twelve models solve fewer tasks as task scope expands, which contradicts any implication that breadth is free.

REC-A8 shows the requirements tradition handles scope by atomicity, not by a positive scope construct.

Accommodation that survives: REC-A10 shows explicit behavioral obligations (constraints, invariants, edge cases) cut hidden-test failures by 47.2 percent, which supports our scope axis's actual content (boundaries, invariants, delegation) while killing the "breadth is free" reading.

P4 (outcome-phrased requirements equal to action-phrased) is absent, not refuted: no source blesses it; wording sensitivity is real (REC-A6); ISO 29148 verifiability is phrasing-agnostic in principle (REC-A1, A2).

Missing constructs our five axes lack, per the mapping: prioritization among competing asks, feasibility of the change, set-level consistency.

### B Grader pathologies: revision required

The documented judge bias direction is opposite to ours.

Judges favor longer outputs (REC-B3: win rate swings 22.9 to 64.3 percent under verbosity instructions) and show position and self-enhancement biases (REC-B1, B2).

No published study documents deflation of strong, fully-specified outputs by rubric-bound judges; the documented compression is top-scale compression with ties (REC-B4).

Reconciliation with our data: our strong drafts are the most detailed and yet scored mid, so verbosity favoritism cannot explain them; the residual is most consistent with under-determined 20-anchors judged against a self-authored truth, exactly the axis-localized finding of iter6 and iter7.

Consequence: the phrase "grader-side compression" in the experiment document should be read as anchor-truth under-determination, and the literature-documented risks we never probed (verbosity, position bias) become a new probe target.

H4 is literature-confirmed: REC-B7 shows CoT variants consistently underperform direct answering across 16 models, explaining the iter5 regression we reverted.

H3 is confirmed-with-warning: few-shot examples materially reshape judge behavior (REC-B1), and REC-B8 shows in-context label bias is directional, which upgrades our catalog-vague contamination from hygiene issue to documented inflation mechanism (also REC-E10).

H7 is confirmed-nuanced: only the best models approach human alignment and stay behind it (REC-B9), biases are model-robust and model-dependent in magnitude (REC-B10), and self-preference shrinks but does not vanish (REC-B11).

### C Requirements to outcomes: premise survives, validity gap exposed

The refutation-seeking priority question was whether prompt-quality grading is doomed; it is not.

Static task and prompt features predict agent success (REC-C4 AUC-ROC; REC-C5 AUC 0.863, with prompt linguistic features in the top contributors for mid-band tasks).

P6 is supported: tests in the prompt raise solve rates (REC-C7), and explicit I/O specifications, edge cases, and stepwise breakdowns drive pass@1 (REC-C8), with diminishing returns flagged for over-specific constraints (REC-C9).

P1 is supported by a strong analog: agents comply with invalid references rather than correct them (REC-C10), so capping unverifiable specifics is the defensible design.

The exposed gap is the sharpest finding of this pass: judgment-based evaluation correlates poorly with execution outcomes.

REC-C2: GPT-4-turbo reaches only kappa 0.21 (Java) and 0.10 (Python) against test results; smaller judges are near zero.

REC-C3: judge precision on over-fixes is 5 to 10 percent; judge-judge agreement measures reliability, not validity.

Consequence: our TSR measures fidelity to our own truth, not predictive validity of the send gate.

The gate's utility is unproven at outcome level until R3 runs.

### D Clarification loops: supported

Question-asking beats silent guessing on unclear instructions (REC-D2, D3), narrows the viable solution space formally (REC-D1), and produces better code in a coding-domain user study (REC-D4).

Silent guessing is measurably fragile: underspecified prompts are 2x as likely to regress across model or prompt changes (REC-D8).

Our 2-3 question budget sits at the published optimum: limiting agents to one to three questions keeps 86 to 94 percent of task reward while cutting attention cost 36 to 73 percent (REC-D5).

Principled exit signals exist and are published designs (REC-D6 EVPI thresholds), validating the ready flag's direction.

Documented caution: clarifying questions raise satisfaction while lowering user scrutiny, so users accept more erroneous responses unchanged (REC-D7); a UI consequence, not a design kill.

R5 has a nearest published proxy (requirement-coverage validators against a known-requirements corpus, REC-D8) but no set-overlap rubric exists; doc-grounded question generation specifically is a genuine literature gap.

### E Prior art and protocol: narrow novelty; protocol needs upgrading

Novelty is narrow, not broad.

Close artifacts: PEEM's nine-axis scored prompt rubric with per-criterion rationales (REC-E1), PromptDoctor's rule-based linting and repair of developer prompts (REC-E2), promptfoo's pre-deployment prompt evaluation (REC-E3), and a five-criterion rubric with Monte-Carlo scoring validated against outcome data at Spearman 0.56 to 0.77 in another domain (REC-E4).

The specific combination, five axes at 0-20 steps of 5 as a pre-send gate on coding-agent feature drafts with worst-of-3 TSR, was not found anywhere.

R1 stands (rationales improve fine-grained judge calibration, REC-E5); R2 stands (self-consistency effects, REC-E6, and Monte-Carlo rubric scoring, REC-E4).

R6 is prior art as an idea (PromptDoctor), novel only in its rule-tier application to prompt drafts.

R8 is refuted in its weak form: a preregistered cross-provider study found judge swaps change rankings (median kappa 0.22; Kendall's tau 0.17 to 0.89), so reproducing a residual on one second model is indicative, not proof of rubric-boundness.

Protocol finding: kappa, ICC, and Spearman are the standard statistics (REC-E7, E9, E1); pointwise scores mask run-to-run noise (REC-B12); single forced-choice truth labels bias validation (REC-E8); and the 0-5 scale shows the strongest human-LLM alignment, leaving our 0-20-in-steps-of-5 scale untested territory (REC-E9).

## KILL evaluation

Rule: KILL fires when at least one core ontology or grader-claim element is directly refuted by multiple independent, high-quality sources with converging mechanism, and no credible accommodation survives.

Candidate 1, compression direction: contradicted by REC-B1, B3, B4 (verbosity favoritism is the documented pathology; no published instance of our direction).

Accommodation survives: the observation "strong drafts score mid" stands in our data; the pathology attribution changes to anchor-truth under-determination, which iter6 and iter7 already localized.

Not a kill of the rubric; a mandatory re-frame.

Candidate 2, sonnet-check inference: REC-E7 directly refutes weak-form cross-judge replication as evidence.

Accommodation survives: the sonnet run remains indicative; R8 is upgraded to a full interaction study and the experiment document is annotated.

Not a kill; a mandatory downgrade of one inference.

Candidate 3, pre-send grading premise: REC-C2 and C3 show LLM-judge scores track execution outcomes poorly.

Accommodation survives: our shipped claim is grader fidelity to an attribute-level truth, not predictive validity; the fidelity claim stands, and predictive validity is labeled unmeasured with R3 promoted to mandatory.

Not a kill; the single most consequential finding of the pass.

Verdict: KILL not fired.

Three mandatory revisions recorded, in section below.

## Structured consensus

Stable consensus, each backed by at least two independent records:

1. Decomposed, decidable rubric anchors improve judge agreement with ground truth (REC-B5, A9, A10).
2. The context, specificity, verification family is a legitimate prompt-quality decomposition for coding work (REC-A4, A3).
3. Clarification loops beat silent guessing, with one-to-three question budgets near optimal and principled exit signals available (REC-D2, D3, D5, D6).
4. Execution outcomes are the gold standard for arbitrating natural-language evaluation claims (REC-C1, C2, C3).
5. Pointwise judge scores require repeated-run aggregation and agreement statistics to be interpretable (REC-B12, E7, E8, E9).
6. CoT traces in a judge's system prompt hurt pattern-based and counting tasks (REC-B7, consistent with our iter5 revert).

Unresolved disagreements, carried forward:

1. Whether our compression residual is anchor-bound, truth-authoring-artifact-bound, or a genuine undocumented deflation mechanism; our data cannot separate these.
2. Whether outcome-phrased and action-phrased requirements are equally assessable; absent, not adjudicated.
3. Whether the scope axis has construct validity at rubric level; unvalidated, with outcome evidence on both sides.
4. Whether the 0-100 gate predicts send success; unmeasured.

## Validity envelope for the five-axis rubric

| Dimension | Inside the envelope | Outside the envelope |
|---|---|---|
| Population | New feature-request drafts, Preflight domain, English, grillable by design docs | Other draft types, other domains, non-English |
| Construct | Five-axis decomposition with decidable anchors (supported); fidelity-to-attribute-truth claims | Scope and proof 20-anchors as settled; claims of construct completeness (prioritization, feasibility, consistency absent) |
| Grader | Haiku-class judges with worst-of-3 aggregation; sonnet as indicative check | Single-run verdicts; judge-swap inferences presented as proof |
| Protocol | TSR plus-or-minus 5 as a coarse fidelity metric, reported alongside per-axis rates and CIs | TSR alone; any absence of agreement statistics; the 0-20 scale as if calibrated |
| Claim type | "The grader agrees with our truth within one step on 11 drafts" | "The gate predicts send success"; any outcome-level claim until R3 |

Breakpoint: any use of the score as a promise of downstream task success exits the envelope.

## Argument map (claims to evidence edges)

| Edge | Claim | Evidence | Type |
|---|---|---|---|
| E1 | Five-axis decomposition is a sound abstraction | A3, A4, A9; A8, A10 | support with scope caveat |
| E2 | Countable anchors beat descriptive bands | B5, A9, A10; B6 nuance | support |
| E3 | Context axis is first-class | A4, A3, A5 | support |
| E4 | Our compression is anchor-bound, not a known pathology | B1, B3, B4 (direction), iter6/iter7 analysis | revision |
| E5 | CoT traces in graders hurt | B7 | literature confirmation of iter5 |
| E6 | Few-shot examples are a directional contamination mechanism | B8, E10 | upgrade of R7 |
| E7 | Judge biases are model-robust | B9, B10, B11 | support for H7 nuance |
| E8 | Judge scores weakly track execution outcomes | C2, C3 | validity gap; R3 mandatory |
| E9 | Prompt/task features predict agent outcomes | C4, C5, C6 | premise survives |
| E10 | Success criteria and explicit obligations improve outcomes | C7, C8, C9, A10 | support for P6 |
| E11 | Agents comply with invented references | C10 | support for P1 |
| E12 | Clarification loops with budgets work | D1-D6, D8; D7 caution | support for H8 |
| E13 | Cross-judge replication is weak artifact-boundness evidence | E7 | downgrade of sonnet check |
| E14 | Agreement statistics are required companions to pointwise scores | B12, E7, E8, E9 | protocol revision |
| E15 | Prompt-rubric prior art exists; exact combination is new | E1, E2, E3, E4 | novelty scope |

## What this pass changes in the experiment document

Three mandatory revisions, all recorded there:

1. The compression finding is re-attributed: the literature-documented judge pathologies push in the opposite direction, so our residual is presented as anchor-truth under-determination, and verbosity and position bias become unprobed risks.
2. The sonnet check is downgraded from "proves rubric-bound" to "indicates robustness at haiku class"; R8 is upgraded to a full models-by-runs interaction study.
3. The send gate's predictive validity is declared unmeasured; R3 outcome labeling is promoted from "recommended next experiment" to "required before any utility claim about the gate".

Also recorded: the catalog-vague contamination is upgraded from hygiene issue to documented directional mechanism (REC-B8), raising the priority of regenerating examples from a disjoint corpus (R7).

## Re-interpretation of our iteration history under the literature

iter5 (worked counting traces) regressed and was reverted; REC-B7 shows this is the expected behavior of CoT in judges on pattern-based tasks, so the revert was correct with independent backing.

iter2 (added Clear example) produced the largest single improvement; REC-B8's directional in-context bias documents the mechanism, and simultaneously implies the verbatim catalog-vague example inflates that case's scores.

The stopping rule (3 of 5 axes for all cases) is met and remains literature-consistent for the decomposition and anchor claims.

The protocol gains a requirement: future reports must carry kappa or ICC alongside TSR, per REC-B12, E8, E9; a 0-5 re-anchoring study is a cheap calibration check per REC-E9.

## Updated research directions

| ID | Direction | Change from the experiment document |
|---|---|---|
| R3 | Outcome-labeled arbitration and predictive-validity study | Promoted to mandatory before any utility claim about the gate; benchmark range to beat or match: Spearman 0.56-0.77 (REC-E4) |
| R8 | Full cross-model interaction study (3 models x 3 runs x 11+ cases) | Upgraded; sonnet check demoted to indicative |
| R9 (new) | Bias probe of our grader: verbosity and position bias measurements | New, from REC-B1, B3, B10 |
| R10 (new) | Independent adjudicator re-scores the 11 drafts | New, breaks truth circularity; REC-E8 shows aggregation scheme choice matters, so the adjudication must be multi-rater |
| R1 | Per-axis rationale field | Stands, now literature-backed (REC-E5) |
| R2 | Median-of-N aggregation | Stands, now literature-backed (REC-E6, E4) |
| R6 | Rule-tier re-anchor (ticket #90) | Reframed: engineering task, not novelty claim (REC-E2) |
| R7 | Disjoint example corpus | Priority raised (documented directional mechanism, REC-B8, E10) |
| R4, R5 | Verifier call; clarification set-overlap | Remain exploratory; nearest proxies only (REC-D8) |

## Limitations of this grounding pass

1. Verification is abstract-level; no full-text PDFs were read, so quotes should be spot-checked before external citation.
2. Snowballing was partial: the Semantic Scholar API rate-limited every attempt, so citation walks ran through search-engine tracing instead.
3. Track E's search channel was dead; product discovery beyond four verified artifacts is incomplete, so the novelty claim is bounded by channel coverage.
4. Recency skew: many records are 2026 preprints not yet peer-accepted, flagged at medium confidence.
5. Records were synthesized by subagents and are provenance-complete, but the synthesizing models are also LLM judges; the corpus inherits the very reliability limits it documents.
6. Absence findings (P4, R4, R5, doc-grounded clarification) are bounded by executed searches, not exhaustive coverage.

## Bottom line for the presentation

The five-axis rubric survives contact with the literature, and its two strongest design choices (decomposed decidable anchors, clarification loop with budget) are independently published results.

The rubric does not get to claim what the literature denies: the score's usefulness for predicting send success is unmeasured, the compression is our anomaly to explain rather than a known pathology, and one-model reproduction is not proof of rubric-boundness.

Presenting those three limits alongside the support is what makes the coworker story credible.

*Grounding pass completed 2026-12-08. KILL not fired. Run log: docs/research/five-axis-dare-log.md.*
