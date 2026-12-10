# Research question and brief: five-axis rubric literature grounding

## North Star (user-confirmed)

Produce a literature-grounded verdict on the five-axis rubric's problem and solution hypotheses (P1-P7, H1-H8, R1-R8), by pre-registering refutation conditions, mapping the prompt-quality and requirements-for-code-generation research landscape, snowballing a screened evidence corpus forward and backward, and red-teaming the claims against that corpus, so that either the coworker-facing experiment document is hardened with independent evidence, or a KILL verdict reports the contradiction and stops the rubric line, in both cases leaving a reusable ontology, evidence corpus, and argument map.

## Primary research question

Does published research on LLM-as-judge evaluation, and on prompt and requirements engineering for LLM code generation, support, contradict, or revise the five-axis rubric's problem claims (P1-P7), solution claims (H1-H8), and research directions (R1-R8)?

## Subquestions, one per claim cluster

| Cluster | Subquestion | Claims at stake |
|---|---|---|
| A Ontology | Do requirement-quality taxonomies and prompt-decomposition studies decompose prompt quality into constructs comparable to our five axes, and is there precedent for breadth tolerance, outcome phrasing, and a first-class context dimension? | P2, P3, P4, H1, H2 |
| B Grader pathologies | Does the LLM-as-judge literature document the compression failure mode we observed, and do rubric decomposition, rationale emission, and grader-model scale affect judge agreement the way our iterations assumed? | P5, H2, H3, H4, H7 |
| C Requirements to outcomes | Is there empirical or causal evidence that prompt and requirement quality affects code-generation outcomes, that verifiable success criteria matter, and that outcome labels are a defensible arbitration device? | P1, P6, R3 |
| D Interactive clarification | Does published work support doc-grounded clarification loops with exit signals for coding agents, and is there counter-evidence that question asking hurts? | P7, H8, R5 |
| E Protocol and prior art | How do published evaluations measure grader fidelity, is our protocol (absolute 0-100 rubric, plus or minus 5 tolerance, worst-of-3 aggregation) defensible, and does a pre-send five-axis prompt rubric already exist? | TSR definition, R1, R2, R4, R6, R7, R8 |

## System under evaluation (context for every evidence record)

Preflight grades coding-agent prompt drafts before sending.

The quick lane scores five axes, each 0 to 20 in steps of 5: context, changeReq, target, scope, successCriterions.

The sum 0 to 100 drives gates: at least 80 is clear (send), 55 to 79 needs-work, below 55 vague.

The deep lane asks doc-grounded clarification questions and emits a ready flag.

The evaluation uses 11 issue-derived drafts, attribute-level ground truth, axis match at plus or minus 5, case pass at 3 of 5 axes, and TSR aggregated worst-of-3.

Shipped results: context 0.91, changeReq 1.00, target 1.00, scope 0.55, successCriterions 0.45.

Strong drafts compress and sonnet reproduces the residual.

## Success criteria for this run

- Each cluster receives a verdict: supports, refutes, mixed, or absent.
- Each non-absent verdict cites at least two independent sources.
- Every record carries provenance: title, venue, year, URL.
- Each acquisition track reports a saturation statement.
- The KILL condition is evaluated explicitly and its evaluation is recorded.

## KILL rule (user standing instruction)

KILL fires when at least one core ontology or grader-claim element is directly refuted by multiple independent, high-quality sources with converging mechanism, and no credible accommodation survives robustness checking.

On KILL the run halts and reports findings.

## Screening rules

Include: peer-reviewed work, arXiv preprints with findings clearly stated, standards (ISO/IEC/IEEE), and industry engineering blogs only when no peer source covers the claim and then at low confidence.

Exclude: sources without an explicit claim-relevant finding, press coverage, and full texts that cannot be verified.

Recency: prefer 2023 to 2026; classic requirements-engineering standards are exempt from the recency preference.

Honesty: when a source is paywalled and only the abstract is verifiable, confidence is capped at medium.
