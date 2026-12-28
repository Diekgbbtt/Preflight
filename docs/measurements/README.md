# Evidence and research index

This index maps the experiment reports, measurement summaries, design documents, architectural decision records and literature notes for the prompt-evaluation feature area.
It records what was tried, what was measured and which decision followed.
Raw intermediary artifacts stay off this branch.
Each summary starts with the branch and commit that holds its raw measurements, prototypes and fixtures.

## Chosen system

The chosen quick review system is the self-contained local learned tier.
It runs MiniLM-L6-v2 q8 embeddings and 49 calibrated shallow heads in pure TypeScript.
The extension worker loads pinned assets with no network call and no ML runtime dependency.
The deterministic rule tier remains the fallback and safety path.
The operator ratified the learned-tier experiment and its thin runtime on 2026-12-28.
See [ADR 0010](../adr/0010-thin-self-contained-learned-tier-runtime.md) and the [thin runtime report](learned-tier-thin-runtime-2026-12-28/results.md).

## Experiment and measurement timeline

| Date | Experiment or report | Question | Measured outcome | Decision record |
|---|---|---|---|---|
| 2026-11-18 | [Quick latency baseline](quick-latency-2026-11-18.json) | What latency baseline applies to quick review? | Baseline recorded for later guardrails | [Cascade measurement plan](../plans/prompt-eval-cascade-measurement-plan.md) |
| 2026-12-07 | [Five-axis rubric evaluation](../reviews/five-axis-experiment.md) | Can a five-axis prompt rubric score drafts reliably? | Strong drafts compressed; scope and proof anchors under-determined | [Five-axis eval](../reviews/five-axis-eval.md), [five-axis experiment](../reviews/five-axis-experiment.md) |
| 2026-12-09 | [Grader pathology study](../reviews/grader-pathology-results.md) | Where does the grader fail across trajectories? | Stagnation 44%, inversion 4%, integrity 5.9%; phantom proof credit | [Grader pathology results](../reviews/grader-pathology-results.md) |
| 2026-12-09 | [v3h rubric comparison](../reviews/v3h-comparison-results.md) | Does a three-top layered rubric remove the pathology? | t0 reached 1.00 on all tops after fix cycle 2; short-draft fragility remained | [v3h comparison results](../reviews/v3h-comparison-results.md) |
| 2026-12-10 | [Prompt evaluation cascade](../reviews/prompt-eval-cascade-results.md) | Does the layered rubric and prompt cascade pass pre-registered tests? | Cross-check reject rate 0.015 in ship zone; t0 1.00/1.00/0.87; latency 11.7-12.2 s | [Cascade results](../reviews/prompt-eval-cascade-results.md), [ADR 0005](../adr/0005-the-rule-tier-adopts-the-layered-rubric.md) |
| 2026-12-22 | [Rule-tier layered prototype](rule-tier-2026-12-22/results.md) | Can deterministic rules adopt the layered rubric without a model call? | Gate passed: top-pair 100%, weighted MAE 11.2, deep precision@3 100% | [ADR 0005](../adr/0005-the-rule-tier-adopts-the-layered-rubric.md) |
| 2026-12-22 | [Draft-map MVP](draft-map-mvp-2026-12-22/results.md) | Do local embeddings and symbolic ranking beat the product path? | Gate failed; leaf recall and quick score accuracy were far below baseline | [Draft-map MVP report](draft-map-mvp-2026-12-22/results.md) |
| 2026-12-22 | [Draft-map shallow-head labeller](draft-map-shallow-heads-2026-12-22/results.md) | Can 49 shallow heads over MiniLM parts label leaves accurately? | Gate failed on first corpus; top-pair 28.89% vs 95.56%, weighted MAE 162.0 vs 25.6 | [ADR 0006](../adr/0006-learned-tier-runtime-data-and-fallback.md) |
| 2026-12-22 | [QA residuals standing gates](prompt-eval-qa-2026-12-22/standing-gates.md) | Does quick prompt v6 pass the standing probes? | Fixture, collapse, and proof probes passed; product panel probe failed 6/15 all-zero | [QA residuals report](../reviews/prompt-eval-qa-residuals.md) |
| 2026-12-22 | [Outcome-label sensitivity pilot](../reviews/qa-outcome-label-pilot-results.md) | Does footprint closure improve first-send outcomes? | Ceiling effect: full and paired arms both 8/8 succeeded-first-send; p = 1.000 | [Outcome pilot results](../reviews/qa-outcome-label-pilot-results.md) |
| 2026-12-22 | [QA deep-review and enhancement check](qa-deep-enhance-2026-12-22/results.md) | Can deep review recover omitted ticket requirements? | Starting drafts 3/4, enhanced 4/4; answers supplied ticket facts, not question targeting | [QA residuals report](../reviews/prompt-eval-qa-residuals.md) |
| 2026-12-23 | [TypeSafe draft-map MVP](draft-map-typesafe-2026-12-23/results.md) | Does one TypeSafe leaf request fix leaf recall? | Leaf micro recall 86.05%, precision 75.51%; quick score gate failed 80.00% top-pair, MAE 37.8 | [ADR 0005](../adr/0005-the-rule-tier-adopts-the-layered-rubric.md) |
| 2026-12-23 | [TypeSafe calibration variants](draft-map-typesafe-calibration-2026-12-23/results.md) | Does per-leaf calibration or a 47-question contract pass? | Both variants failed quick score gate; 47-question contract added 18.42% input tokens | [Cascade plan](../plans/prompt-eval-cascade-plan.md) |
| 2026-12-23 | [TypeSafe reconciled evaluation](draft-map-typesafe-reconciled-2026-12-23/results.md) | Does reconciled truth and median-of-3 change the gate? | Fixed-0.7 tied the 11-case primary gate; all-15 and self-derived pools failed | [Cascade plan](../plans/prompt-eval-cascade-plan.md) |
| 2026-12-23 | [Learned shallow-head tier](learned-tier-2026-12-23/results.md) | Does a rebuilt 49-head tier add value with fallback? | Gate passed through fallback; no learned non-fallback value; adoption guard failed | [ADR 0006](../adr/0006-learned-tier-runtime-data-and-fallback.md) |
| 2026-12-23 | [Audited realistic corpus](learned-tier-realistic-2026-12-23/results.md) | Does an audited realistic corpus clear the adoption guard? | Gate and adoption guard passed; non-fallback share 21.74% | [ADR 0007](../adr/0007-audited-realistic-corpus-clears-adoption-guard.md) |
| 2026-12-23 | [Boundary stress test](learned-tier-boundary-stress-2026-12-23/results.md) | Does the learned tier beat rule on frozen units? | No; zero improved units, seven worsened, sixteen ties | [ADR 0008](../adr/0008-fallback-boundary-analysis-rejects-activation.md) |
| 2026-12-23 | [Realistic stress prompts](learned-tier-realistic-stress-2026-12-23/results.md) | Does the learned tier transfer to new wording? | Learned-only beat rule; part-consensus hybrid improved locked confirm; frozen target failed | [ADR 0009](../adr/0009-realistic-stress-prompts-part-consensus-gate.md) |
| 2026-12-24 | [v4 relabel and retrain](learned-tier-v4-relabel-2026-12-24/results.md) | Do enriched v4 definitions repair labels and improve the model? | Blind audits 90.98% and 88.52% exact; leaf micro F1 83.73%; frozen gate still failed | [v4 proposal](../research/leaf-attribute-redefinitions-v4-proposal.md), [ADR 0008](../adr/0008-fallback-boundary-analysis-rejects-activation.md) |
| 2026-12-28 | [Thin runtime audit](learned-tier-thin-runtime-2026-12-28/results.md) | Can the learned tier ship without heavy dependencies? | 96.96% smaller addition; zero ML runtime dependencies; parity held | [ADR 0010](../adr/0010-thin-self-contained-learned-tier-runtime.md) |

Live privacy and provider probes are recorded in [live-check-13-2026-11-24](live-check-13-2026-11-24/), [live-check-16-2026-11-28](live-check-16-2026-11-28/), [live-check-46-2026-11-24](live-check-46-2026-11-24/), and [live-check-48-2026-11-24](live-check-48-2026-11-24/).

## Architecture decisions

- [ADR 0001: neutralise @ mentions in Claude stdin](../adr/0001-neutralize-at-mentions-in-claude-stdin.md)
- [ADR 0001: text search uses policy-allowed paths](../adr/0001-text-search-searches-only-policy-allowed-paths.md)
- [ADR 0002: Claude CLI spawns in an empty temporary directory](../adr/0002-claude-cli-spawns-in-empty-temporary-directory.md)
- [ADR 0002: the tool owns filter order and cap](../adr/0002-the-tool-owns-filter-order-and-cap.md)
- [ADR 0003: determinism contract is same set and order](../adr/0003-determinism-contract-is-same-set-and-same-order.md)
- [ADR 0004: session context hides absent sources](../adr/0004-the-session-context-hides-absent-sources.md)
- [ADR 0005: rule tier adopts the layered rubric](../adr/0005-the-rule-tier-adopts-the-layered-rubric.md)
- [ADR 0006: learned tier is local, fallback-guarded and inactive](../adr/0006-learned-tier-runtime-data-and-fallback.md)
- [ADR 0007: audited realistic corpus clears the adoption guard](../adr/0007-audited-realistic-corpus-clears-adoption-guard.md)
- [ADR 0008: fallback boundary analysis rejects activation](../adr/0008-fallback-boundary-analysis-rejects-activation.md)
- [ADR 0009: realistic stress prompts and part-consensus gate](../adr/0009-realistic-stress-prompts-part-consensus-gate.md)
- [ADR 0010: thin self-contained learned-tier runtime](../adr/0010-thin-self-contained-learned-tier-runtime.md)

## Design documents and plans

- [Cascade master plan](../plans/prompt-eval-cascade-plan.md)
- [Cascade specification](../plans/prompt-eval-cascade-spec.md)
- [Cascade feature descriptions](../plans/prompt-eval-cascade-features.md)
- [Cascade design brief](../plans/prompt-eval-cascade-design-brief.md)
- [Cascade impact maps](../plans/prompt-eval-cascade-impact-maps.md)
- [Cascade measurement plan](../plans/prompt-eval-cascade-measurement-plan.md)
- [QA measurement plan](../plans/prompt-eval-qa-measurement-plan.md)
- [Outcome-label arbitration plan](../plans/qa-outcome-label-arbitration.md)
- [TypeSafe request contract](../plans/draft-map-typesafe-request-contract.md)
- [TypeSafe MVP plan](../plans/draft-map-typesafe-mvp-plan.md)
- [TypeSafe calibration plan](../plans/draft-map-typesafe-calibration-plan.md)
- [TypeSafe reconciled plan](../plans/draft-map-typesafe-reconciled-plan.md)

Prototype source code and raw artifacts are not part of this PR.
Measurement summaries stay under `docs/measurements`; raw data, prototypes and copied artifacts stay on the branch and commit named at the top of each summary.

## Research and literature grounding

- [Five-axis literature corpus](../research/five-axis-literature-corpus.md)
- [Five-axis literature grounding review](../reviews/five-axis-literature-grounding.md)
- [Five-axis ontology](../research/five-axis-ontology.md)
- [Five-axis research question](../research/five-axis-research-question.md)
- [Five-axis DARE log](../research/five-axis-dare-log.md)
- [v3h ontology](../research/v3h-ontology.md)
- [v3h plan](../research/v3h-plan.md)
- [v3h research question](../research/v3h-research-question.md)
- [Cascade attribute collection](../research/cascade-attribute-collection.md)
- [Leaf attribute redefinitions v4 proposal](../research/leaf-attribute-redefinitions-v4-proposal.md)
- [Research workbench](../research/research-workbench.md)
- [Paper architecture](../research/paper-architecture.md)
- [Paper introduction](../research/paper-section-1-introduction.md)
- [Paper introduction review](../research/paper-section-1-introduction-review.md)
- [Paper introduction humanised](../research/paper-section-1-introduction-humanised.md)
- [CHI 2027 poster draft](../research/chi2027_posters_sigconf_draft.tex)
- [Solution limitations](../research/solution-limitations.md)
- [User requirements](../USERS_REQUIREMENTS.md)

## Reviews and result reports

- [Five-axis evaluation](../reviews/five-axis-eval.md)
- [Five-axis experiment](../reviews/five-axis-experiment.md)
- [Five-axis axis quality scale](../reviews/five-axis-axis-quality-scale.md)
- [Grader pathology results](../reviews/grader-pathology-results.md)
- [v3h comparison results](../reviews/v3h-comparison-results.md)
- [Prompt evaluation cascade results](../reviews/prompt-eval-cascade-results.md)
- [QA residuals report](../reviews/prompt-eval-qa-residuals.md)
- [QA experiments overview and issue map](../reviews/qa-experiments-overview-issue-map.md)
- [QA outcome-label pilot results](../reviews/qa-outcome-label-pilot-results.md)
- [Architecture](../ARCHITECTURE.md)
- [Project glossary](../../CONTEXT.md)
