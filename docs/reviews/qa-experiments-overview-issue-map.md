---
artifact: qa-experiments-overview-issue-map
version: "1.0"
created: 2026-12-22
status: complete
---

# Prompt-evaluation experiments overview and open-issue capture map

Intermediary measurement artifacts for the experiments below live on `feat/draft-map-shallow-heads` at commit `c8b0da0`, `feat/prompt-eval-qa` at commit `faafc42`, and `feat/draft-map-reconciled-eval` at commit `b14f68e`, depending on the experiment.

This document zooms out over the whole evaluation chain, names the residual critical quality defects, lists the open issues on origin, and maps each hypothesised root cause to open-issue capture.

## 1. Experiments overview, start to finish

| When | Experiment | Scope | Key result | Residual carried |
|---|---|---|---|---|
| 2026-12-07 | Five-axis rubric eval (`docs/reviews/five-axis-eval.md`) | Rubric v2, quick prompt iter0-7, 11 cases | Shipped iter7: TSR 11/11 worst-run; scope 0.55, successCriterions 0.45; strong drafts compressed | Scope/proof anchors under-determined; single-run variance; rule tier still four axes |
| 2026-12-09 | Grader-pathology trajectories (`docs/reviews/grader-pathology-results.md`) | 4 trajectories x 4 states x 3 calls plus 4 deep captures | Stagnation 44%; inversion 4%; integrity 5.9%; phantom proof credit; delegation penalty | Anchor under-determination; label-free proof counting; delegation penalty |
| 2026-12-09 | v3h hierarchical rubric comparison (`docs/reviews/v3h-comparison-results.md`) | 3-top rubric over 8 trajectories | t0 1.00 on all tops after fix cycle 2; 8/8 saturate; two fragilities found | Clause-fragment fixture states; short-draft zero-collapse (frame error) |
| 2026-12-10 to 2026-12-11 | Cascade Phases 0-H and Phase G (`docs/reviews/prompt-eval-cascade-results.md`) | Layered rubric v3, quick prompt v4, deep-v7, improve v3; 45 t0 runs, 90 trajectory runs, deep capture, benchmark | Falsification gate 0.015 ship zone; t0 1.00/1.00/0.87; saturation 0.89; latency 11.7 s median | Bimodal collapse; sentence fixtures; footprint outcome labels; benchmark design; truth re-derivation; near-marginal rate failures |
| 2026-12-16 | Ticket-aware deep review eval on `origin/lane-2/123-ticket-context-eval` (`#123`, `docs/measurements/ticket-context-2026-12-16/README.md`) | 2 x 2: deep-v4 or v5 candidate, ticket absent or present; 40 ticket drafts plus 11 no-ticket | Excluded-item questions 31 to 0; recall 17.3% to 56.9%; precision 66.4% misses 75% | One more prompt iteration before Phase B product change |
| 2026-12-22 | QA residuals session (`docs/reviews/prompt-eval-qa-residuals.md`) | Four residuals: fixtures v1.1, quick prompt v6, outcome-label arbitration, benchmark redesign | Fixture check, tests, fake-CLI probes and benchmark pipeline pass; outcome sensitivity pilot ran 16 agent runs and 48 quick calls; prompt v6 panel gate failed at 6/15 all-zero and R1 stopped the remaining suites | Prompt v6 t0/trajectory/benchmark suites unexecuted; quick review lane moved to parallel agent; QA session passed by owner |
| 2026-12-22 | Outcome-label sensitivity pilot (`docs/reviews/qa-outcome-label-pilot-results.md`) | Study-kit tasks A and B; 8 matched pairs; 16 agent runs; 48 quick-lane calls | Full 8/8 and paired 8/8 succeeded-first-send; exact McNemar p = 1.000; ceiling | Footprint-closure effect untested; oracle needs sensitivity design; truth 20 unchanged |
| 2026-12-22 | Deep-review and enhancement check (`docs/measurements/qa-deep-enhance-2026-12-22/results.md`) | Two less specific study-kit drafts with one omitted requirement each; deep-v7, answers, improve v3, hidden tests | Starting drafts 3/4; enhanced prompts 4/4; deep review asked technical implementation questions, not the omitted requirement | Recovery came from ticket facts in answers (workspace artifact), not question targeting; quick score stayed 88 on all four drafts |

Limitations carried across the chain: single model and single day per experiment; no cross-model replication; the deep-lane captures were partly orchestrator-authored; day-level drift is visible (the same delegation draft scored 35 to 40 in one session and 75 in another).

## 2. Residual critical quality defects

| ID | Defect | Evidence | Hypothesised root cause | Mitigation or status |
|---|---|---|---|---|
| Q1 | Bimodal zero/near-zero scoring on short imperative one-liners | Trajectory t0: `catalog-vague` 44/0/13, `rules-vague` 0/44/0; t0 suite `answers-vague` 0/50/38, `gaps-vague` 19; v3h collapse 7/8 calls; prompt v6 panel probe 6/15 all-zero | Originally a frame error; diagnostic probes show collapse persists on v4, v5 and v6 variants with empty labels, `functional: 5` and all-zero tops, so framing alone is not the cause | Quick prompt v6 deterministic; standing probes ran; product panel gate red at 6/15 all-zero, R1 stopped the remaining suites; quick review lane with parallel agent |
| Q2 | Footprint-closure truth under-determination and insensitive outcome oracle | `changeReq` 15 against truth 20 on 6 mid/strong cases; 37% flag tier; pilot 16/16 success with p = 1.000 | Truth authored from rubric rules, not agent outcomes; hidden-test tasks pass completely specified drafts in both arms | Outcome pilot accounted passed; no truth change; iterate on sensitive oracle |
| Q3 | Proof-top mid-draft misses and named-test credit | `successCriterions` 0.87 vs v3hfix2 1.00; `catalog-mid` proof 0 vs 15 in 2 of 3 runs; `fewshot-rewrite` proof 5 vs 15 | Named-test credit judgment anchor and label-free anchor disagree on mid drafts | Not fixed; cross-check converts one to reject, others remain scored misses |
| Q4 | Run-to-run variance and single-run instability | Mean per-top spread 3.4 vs 1.3 in v3h; identical runs move 1 to 2 steps; quick runs on the four enhancement drafts spread 81 to 100 across drafts | Label echo plus judgment anchors plus stochastic sampling; medians mask noise | Leaf telemetry proposed in #132; no variance or aggregation fix yet |
| Q5 | Context over-count | Context leans over by one step on 7 of 15 t0 cases | Extended leaf classes count generously; presence-only counting | Symptom cited in #132; no dedicated fix |
| Q6 | Truth re-derivation under extended grounds incomplete | v3h top truths reused unchanged for the product profile | Truth provenance predates the extended grounds and was never outcome-labeled | Partly addressed by #129 for proof truths only |
| Q7 | Rule-tier notes and suggestions remain context-blind and misaligned | User example: `"that"` relative pronoun flagged by new lexicon; "recently changed" target suggestion; stale weak-target/no-done notes; rule tier not aligned with layered rubric | Rule tier untouched by cascade scope; lexicon has no syntax check; old four-dimension anchors remain | #20, #104, #90 cover parts; quick review lane in parallel |
| Q8 | Quick score insensitive to recovered leaf detail | Median 88 on A-start, A-enhanced, B-start, B-enhanced; single runs 81 to 100 | Coarse top-band scoring on v4 prompt plus haiku; top score tracks bands, not restored leaf detail | Quick review being improved by parallel agent |
| Q9 | Deep review cannot know omitted ticket requirements (expected scope boundary) | Deep review asked technical implementation questions; enhancement recovery came from ticket facts supplied in answers | Deep lane lacks task/ticket source; requirement gaps are out of scope because they would be fabricated | Captured by #123 and #128; #123 misses precision target 66.4% vs 75%, one iteration pending |
| Q10 | Measurement-harness defects | Clause-fragment fixtures; invalid cross-prompt benchmark parse; outcome-pilot ceiling; contaminated `catalog-vague` fixture (`v2` prompt example) | Fixture authoring, prompt-contract mismatch in parser, task difficulty, fixture contamination | Fixtures v1.1, benchmark redesign and pilot recorded; live reruns pending; contamination open |

## 3. Open issues on origin (`Diekgbbtt/Preflight`, fetched 2026-12-22)

There are 22 open issues.

### Study-derived change requirements

- #128 Ground deep review and improved prompt in mapped workspace sources (CR-1)
- #129 Count Manual verification procedure as a proof leaf attribute (CR-2)
- #130 Rename Named cross-component consequence to Related feature interaction (CR-3)
- #131 Add BDD synonyms and regenerate disjoint prompt examples (CR-4, CR-8)
- #132 Record emitted leaf attribute labels in the study log (CR-5)
- #133 Add the template invariance gate and never-question-structure rule (CR-6)
- #134 Stop deep review questions when the latest fresh quick score reaches the threshold (CR-7)

### Deep review and improved prompt

- #123 Evaluate a ticket-aware deep review against the study's missed questions
- #125 Improved prompt: keep it short
- #126 Improved prompt: no new placeholders once every question is answered
- #127 Panel: highlight what's left to fill in

### Quick feedback and rules

- #104 Quick feedback purely symbolic rules are defective -- do not consider surrounding context and multiple potential interpretations
- #90 Enhance the local rule suggestions, measured on the benchmark
- #20 enhance purely symbolic syntax check

### Feature areas and parents

- #33 Evaluation and research feature area
- #31 Send and integrations feature area
- #30 Score and send gate feature area
- #29 Authoring and panel feature area
- #28 Architecture and delivery plan
- #27 Quality score: LLM dimension scoring with opt-in send gate
- #25 Extensive feedback feature area
- #19 Quick feedback feature area

## 4. Root-cause capture map

| Hypothesised root cause | Open issue capture | Verdict |
|---|---|---|
| Q1 Frame error on imperative one-liners | None; #104 concerns symbolic rule notes, not LLM zero-collapse | Not captured |
| Q10 Clause-fragment fixture integration states | None in the issue tracker; tracked only in the QA plan and fixed on `feat/prompt-eval-qa` | Not captured |
| Q10 Cross-prompt benchmark contract mismatch, warm-up asymmetry, validity | None in the issue tracker; tracked only in the QA plan and fixed on `feat/prompt-eval-qa` | Not captured |
| Q2 Footprint-closure truth provenance and outcome-oracle ceiling | None concrete; the generic #33 area only mentions experiment protocol and task outcome | Not captured |
| Q2 Footprint-closure anchor under-detection (15 vs 20, flag concentration) | None; #132 collects leaf telemetry but does not name under-detection | Not captured |
| Q3 Proof-top mid-draft misses and named-test credit | None direct; #129 and #131 expand proof leaves and synonyms, #132 adds telemetry, none names the miss | Not captured |
| Q4 Run-to-run spread and single-run noise | #132 cites the 1.3 to 3.4 spread and asks for leaf usage counts | Partially captured |
| Q5 Context over-count on 7 of 15 cases | #132 cites the symptom and motivates per-leaf counts | Partially captured |
| Q6 Truth re-derivation under extended grounds | #129 re-derives the 15 proof truths for the new leaf; #33 umbrella for outcome ground | Partially captured |
| Q7 Rule matching ignores context (pronouns including "that", broad nouns) | #20 states the exact pronoun defect; #104 states the general symbolic-rule context defect | Completely captured |
| Q7 Rule-tier suggestions misaligned with layered rubric and noisy "recently changed" suggestion | #90 covers overhauling local rule suggestions, pronouns and duplicate questions; does not name layered-rubric alignment | Partially captured |
| Q8 Quick score coarsened and insensitive to restored leaf detail | #132 telemetry only; quick review lane handled by a parallel agent | Partially captured |
| Q9 Deep review requirement blindness; quality gain from ticket facts as workspace artifact | #123 ticket-aware deep review evaluation; #128 workspace-source grounding and verified facts | Completely captured |
| Q10 Fixture and prompt-example contamination | #131 CR-8 disjoint examples and seam test; does not name the `catalog-vague` fixture | Partially captured |
| Improved-prompt length and placeholder hygiene | #125 keep it short; #126 no new placeholders; #127 highlight and count placeholders | Completely captured |

## 5. Completely not captured by open issues

These root causes have no matching open issue on origin. They are highlighted for follow-up.

1. **Q1 imperative one-liner collapse**: the most critical residual risk. Quick prompt v6 exists, but its product panel gate failed at 6/15 all-zero and the remaining suites stopped under R1; no issue tracks it.
2. **Q2 footprint-closure truth provenance and the insensitive outcome oracle**: the pilot hit a ceiling; neither the footprint-closure truth re-anchoring nor the outcome-oracle design is an issue. Only the broad #33 area mentions experiments and task outcomes.
3. **Q2 footprint-closure anchor under-detection**: the six `changeReq` 15-vs-20 cases and the concentrated flag tier have no issue.
4. **Q3 proof-top mid-draft misses and named-test credit**: the `catalog-mid` and `fewshot-rewrite` proof misses and their mechanism have no issue. #129 and #131 change the leaf inventory, not this miss.
5. **Q10 sentence-fragment fixture integration**: fixed on the QA branch, but no issue records the defect or the live rerun gate.
6. **Q10 cross-prompt benchmark design**: fixed on the QA branch, but no issue records the contract mismatch, warm-up asymmetry or validity rule.

## 6. Recommended follow-up

- Track Q1 as an issue until the quick-lane fix passes the panel probe, t0 suite and trajectory suite; prompt v6 failed the panel gate at 6/15 all-zero.
- Open one issue for the footprint-closure outcome oracle and truth arbitration (Q2), covering the ceiling, the wording of the five choices and the pre-registered decision rule.
- Open one issue for the proof-top mid-draft misses and named-test credit (Q3), with the two recorded cases as fixtures.
- Open one issue for run-to-run variance and context over-count (Q4, Q5), or extend #132 from telemetry to a fix decision after leaf data lands.
- Record the fixture v1.1 rerun and the benchmark live run as acceptance steps in the QA plan or a tracking issue (Q10).
- Link #90 and #104 explicitly to the rule-tier alignment gap and the `recently changed` suggestion (Q7).
