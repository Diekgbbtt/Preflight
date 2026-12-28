# Domain ontology: prompt-quality grading for feature requests

Status: v1, drafted before corpus acquisition per the approved order.

Purpose: fix vocabulary and search synonyms before literature work, so queries cover constructs the literature names differently.

## Concepts

| # | Concept | Definition in our system | Expected literature synonyms and constructs | Verified by cluster |
|---|---|---|---|---|
| 1 | FeatureRequestDraft | A draft asking the coding agent to build or extend something that does not exist yet | user prompt, task instruction, natural-language requirement, issue description | A |
| 2 | QualityAxis | A decomposable scoring dimension of draft quality | requirement quality attributes: completeness, unambiguity, consistency, verifiability, testability; prompt taxonomies: instruction clarity, context provision, output constraints | A |
| 3 | RubricAnchor | A countable level definition (0/5/10/15/20) per axis | scoring rubric levels, evaluation criteria, checklists for judges | A, B |
| 4 | GraderModel | The LLM acting as judge (haiku, sonnet) | LLM-as-a-judge, model-based evaluation, automatic metric | B |
| 5 | GraderPathology | Compression of strong drafts, halo effects, leniency, position bias, self-preference, run-to-run instability | judge bias and reliability literature | B |
| 6 | GroundTruthAttribute | Per-axis truth values with rationale, authored by the rubric owner | reference-based evaluation, human annotation | B, C |
| 7 | OutcomeLabel | Succeeded-first-send, needed-clarification, failed, from real agent runs | execution-based evaluation, downstream task success, test pass rate | C |
| 8 | SendGate | The 80/55 thresholds converting a score into a decision | score calibration, decision thresholds | B, E |
| 9 | ClarificationLoop | Deep-lane grilling with doc-grounded questions and a ready flag | clarifying-question generation, interactive refinement, repair loops, when-to-stop signals | D |
| 10 | Protocol | TSR, plus or minus 5 tolerance, worst-of-3 aggregation | agreement statistics: kappa, ICC, Spearman; pairwise win rate; self-consistency | E |

## Relations

| Relation | Meaning |
|---|---|
| draft assessed-by grader | The quick lane scores a draft |
| grader guided-by rubric | Anchors and examples shape the grader |
| axis operationalizes construct | Each axis is meant to realize a literature construct |
| grader exhibits pathology | The compression residual is a judge pathology candidate |
| outcome arbitrates anchor | Outcome labels are proposed to settle the two 20-anchors (R3) |
| protocol measures fidelity | TSR and agreement statistics measure grader fidelity |

## Axis-to-construct mapping hypotheses, to verify in Stage 5

| Our axis | Mapped literature construct | Refutation channel if mapping fails |
|---|---|---|
| context | context sufficiency, task background provision | no literature treats context as a first-class dimension |
| changeReq | completeness and actionability of the requested change | action-outcome phrasing equivalence unsupported |
| target | specificity and unambiguity of references, verifiability | inventability not penalized in literature constructs |
| scope | atomicity, scope boundaries, protected invariants, delegation | no literature counterpart exists (strongest H1 risk) |
| successCriterions | verifiability, testability, acceptance criteria, definition of done | verifiability reserved for post-hoc testing only |

## Open ontology risks

The scope axis may have no literature counterpart; that is the primary refutation channel for H1.

Axis independence is untested; the corpus must be checked for construct covariance.

Terminology drift is expected; the mapping table is a hypothesis, not a finding.
