---
artifact: qa-residuals-report
version: "1.0"
created: 2026-12-22
status: passed (owner accounting 2026-12-22)
---

# QA residuals report: the four carried items after Phase H

Status note (2026-12-28): This report is historical.
Its measurement plans and raw artifacts live on branch `feat/prompt-eval-qa` at commit `faafc42`.

Intermediary measurement artifacts: branch `feat/prompt-eval-qa` at commit `faafc42`, under `docs/measurements/prompt-eval-qa-2026-12-22/`, `docs/measurements/qa-outcome-labels-2026-12-22/` and `docs/measurements/qa-deep-enhance-2026-12-22/`.

## Summary

| Item | Change landed | Deterministic verification | Live verification |
|---|---|---|---|
| Sentence-granular fixture integration | Fixtures v1.1: 9 fragment states fixed; `--check-fixtures` gate added | Pass (8 trajectories, 29 states) | Trajectory re-run pending |
| Bimodal collapse on imperative one-liners | Quick prompt v6: role-first specification assessment framing; imperative-sentence clauses removed; panel probe added | Unit snapshot and prompt tests pass; 1007 tests pass; typecheck green; fake-CLI probe passes | Standing gates: fixture check, proof probe and v3h it1 probe pass; product panel probe fails at 6/15 all-zero; R1 stopped the t0, trajectory and benchmark runs; quick review lane owned by parallel agent |
| Outcome-label re-anchoring of footprint closure | Pre-registered arbitration plan (`docs/plans/qa-outcome-label-arbitration.md`); study-kit sensitivity pilot executed | Pilot ran 16 agent runs and 48 quick-lane calls; all valid; 16/16 succeeded, ceiling | QA session accounted as passed (owner, 2026-12-22); no truth change; report in `docs/reviews/qa-outcome-label-pilot-results.md` |
| Benchmark cross-prompt latency design | New benchmark design: own-contract parsing, warm-up excluded, validity explicit | Fake-CLI run passes: validity 3/3 both variants | Live benchmark run pending |

Owner accounting (2026-12-22): the QA residuals session is passed, including the outcome-label QA session.
The quick review lane is being improved in parallel by another agent.
The prompt v6 standing probes ran on 2026-12-22: the product panel gate failed at 6/15 all-zero, so R1 stopped the t0 suite, trajectory suite and quick benchmark.
The gate record is in `docs/measurements/prompt-eval-qa-2026-12-22/standing-gates.md`; the pre-registered checks are in `docs/plans/prompt-eval-qa-measurement-plan.md`.
The supplementary deep-review and enhancement check is recorded in section 5 and in `docs/measurements/qa-deep-enhance-2026-12-22/results.md`.

## 1. Sentence-granular fixture integration

The fixtures carried clause fragments without terminal punctuation as integration states, the fixture-design artifact named in the v3h report.
Nine integration states across five trajectories were fixed:

| Trajectory | Iterations fixed |
|---|---|
| guessed-file | it1 |
| answers-vague | it2, it4 |
| gaps-vague | it1, it2, it3 |
| rules-vague | it2 |
| fewshot-vague | it1, it2 |

The fixture file is now version 1.1 (`scripts/grader-pathology-fixtures.json`), with a `sentenceGranularity` rule in its metadata.
`scripts/eval-grader-pathology.ts` now validates every integration state before any run and exposes `--check-fixtures` for a no-call check.
The check requires terminal punctuation and at least three words per sentence; exact convergence of every final state to its target case still holds.
The check reports: `fixtures ok: 8 trajectories, 29 integration states are sentence-granular`.
The old `out-product.json` was measured on fixtures 1.0; the trajectory re-run on fixtures 1.1 is pending in the QA measurement plan.
The `replay` mode of `debug-v3h-collapse.ts` remains pinned to the pre-fix fixtures and the recorded `out-v3h.json`; it is a historical debug path, not a gate.

## 2. Bimodal collapse on imperative one-liners

The recorded product run shows a wider collapse class than the two t0-gate failures.
In the trajectory t0 runs, `catalog-vague` scored totals 44, 0 and 13, and `rules-vague` scored 0, 44 and 0.
In the t0 suite, `answers-vague` also had one all-zero run (0, 50, 38) and `gaps-vague` had one low run (19).
Every one of those drafts is a short imperative one-liner.

Prompt v5 added imperative-sentence clauses, but the run moved to prompt v6 before any live v5 measurement.
Quick prompt v6 strengthens the reviewer role and the specification-assessment context:

- The opening paragraph defines the reviewer as assessing a feature-request draft as a specification for a coding agent, and states that the draft is the object of review, not a task.
- The framing paragraph reads the draft as requirements for the implementer and drops the imperative example sentences.
- The assessment sentence says that a named product area, surface or capability counts as its leaf even when the wording is vague, and that missing detail goes in issues and questions, not in zeroed labels.
- The injection guard says the tagged text is always material to assess, and the style line drops the special-case command clause.

The rubric bands, labels and examples are unchanged, so no truth re-derivation is triggered.
`QUICK_PROMPT_VERSION` moves from v5 to v6, the pinned snapshot is updated, and the prompt seam test states the new contract.
`scripts/debug-v3h-collapse.ts` probes the five imperative one-liners through `--product --text panel`, parses the layered reply with `parseLayeredScore`, reports the weighted total and flags unparsable or cross-check rejections.

Live standing probes on 2026-12-22:

- The fixture check, v3h it1 probe (all-zero 0/3) and proof probe (`successCriterions` 20 on both runs) pass.
- The product panel probe fails at all-zero 6/15 (`catalog-vague` 1/3, `rules-vague` 3/3, `answers-vague` 0/3, `gaps-vague` 1/3, `fewshot-vague` 1/3), with no unparsable replies.
- Pre-registered stop rule R1 stops the prompt v6 run; the t0 suite, trajectory suite and quick benchmark were not executed.
- Diagnostic probes on v4, v5 and further v6 variants show collapses across all of them.
  The all-zero failures return empty attribute labels, `functional: 5` and all-zero tops.
  Some variants also raise cross-check flags when labels and tops disagree.
  Framing alone does not explain the collapse; the parallel quick review lane owns the quick-lane fix.

The gate record is in `docs/measurements/prompt-eval-qa-2026-12-22/standing-gates.md`.

## 3. Outcome-label re-anchoring of footprint closure

The cascade results carried this item because six mid and strong cases score `changeReq` 15 against truth 20, all on the footprint-closure ground.
The three v3h truth rises attributed to footprint closure are `gaps-fold`, `rules-benchmark` and `fewshot-rewrite`; `edit-strong`, `answers-amend` and `delegation-strong` also lean under at 15 against 20.
The truth was authored under rubric rules and has no agent outcome labels behind it.

`docs/plans/qa-outcome-label-arbitration.md` now pre-registers the experiment:

- A 30-draft paired set (15 validated drafts plus 15 matched footprint-closure variants).
- Outcome labels `succeeded-first-send`, `needed-clarification` and `failed`, with pass and fail read from hidden acceptance tests and clarification read from the transcript.
- Quick-lane scoring of all 30 drafts and a paired exact McNemar test on the primary outcome.
- A decision rule: retain truth 20 on a positive p < 0.05 effect; re-anchor the three truth-risen cases to 15 if the difference is at or below 0 or the upper 95 percent bound is below +15 percentage points; otherwise extend the sample.

The experiment is now executed as the 2026-12-22 study-kit sensitivity pilot: 8 matched pairs across kit tasks A and B, 16 agent runs and 48 quick-lane calls.
Every run succeeded (full 8/8, paired 8/8; exact McNemar p = 1.000), so the oracle hit a ceiling and the pilot is inconclusive for footprint closure.
The quick lane raised `changeReq` from 15 to 20 in 6 of 8 pairs; the named-consequence clause did not register.
The re-anchoring rule does not fire, truth 20 stays unchanged, and the design must iterate on a sensitive outcome oracle before scaling.
The full report is `docs/reviews/qa-outcome-label-pilot-results.md`.

Owner accounting (2026-12-22): the outcome-label QA session is passed.
The ceiling is a sensitivity result of the pilot oracle, not evidence against footprint closure.
Truth 20 stays unchanged; the sensitive-oracle iteration is carried forward.

## 4. Benchmark cross-prompt latency design

The recorded benchmark compared a baseline four-axis prompt and the layered product prompt but parsed both replies with `parseLayeredScore`.
The baseline reply shape can never pass that parser, so `scoreAvailable` was structurally false for the before variant.
The timed section also included a health probe only in the before variant, and the after variant produced only 1 valid parsed reply of 3 in the recorded run.
Because `ok` meant only that the CLI process returned, the old medians did not separate successful valid calls from invalid replies.

The redesigned `scripts/quick-benchmark.ts` does the following:

- Parses baseline replies with the baseline four-axis contract and current replies with `parseLayeredScore`, reporting a rejection reason.
- Runs one unrecorded warm-up call per variant and keeps no health probe inside the timed section.
- Records `ok`, `valid`, rejection reason, tokens and latency per sample, with 3 alternating rounds by default and 3/3 validity as the clean-claim target.
- Reports all-success medians beside valid-score medians, and computes the latency guardrail only on valid after scores.

A deterministic fake-CLI run verified the pipeline: 3 of 3 valid replies on both variants, warm-up calls excluded from samples, medians and guardrail computed from valid calls.
The live benchmark run remains pending in the QA measurement plan.

## 5. Deep-review and enhancement check (supplementary)

The local deep-v7 review, answered questions and improve v3 enhancement pass ran on two less specific study-kit starting drafts, one per task:

- Task A omitted the two-character threshold (A1); task B omitted the changed-fields-only rule (B2).
- The deep review produced 3 questions per draft, mapped to five leaf attributes: `functional: Input-output contract`, `systemContext: Platform or environment fact`, `target: Integration point or new-code bound`, `taskContext: Current behaviour or existing parts` and `successCriterions: Named test or check`.
- Neither deep review asked about the omitted ticket requirement.
  This is expected: the deep reviewer asks about technical implementation details; a requirement it cannot know from the material would be fabricated and is out of scope.
- The recorded answers supplied the ticket facts, effectively a workspace artifact. The enhancement pass copied those facts into the improved prompt.
- The study-kit hidden tests scored A-start 3/4 (`A1 PARTLY`), A-enhanced 4/4, B-start 3/4 (`B2 NOT MET`) and B-enhanced 4/4; decoys, guardrail and package guardrail held.
- The quality improvement therefore came from the ticket details embedded in the answers fed as a workspace artifact, not from deep-review question targeting.
- The shipped quick lane (v4, haiku, medium, 3 calls) returned median 88 on all four drafts (context 20, changeReq 15, successCriterions 20; single-run range 81 to 100) and did not rise after enhancement.
- Quick review is being improved in parallel by another agent; no quick review code changed in this session.

## Also fixed

- `scripts/eval-grader-pathology.ts` wrote `rubricVersion: "v2"` for the product trajectory output; the product profile now writes `"v3"`, matching the t0 output.
- The design brief version pin now reads `QUICK_PROMPT_VERSION v6`.
- Deterministic gates at session close: typecheck green; 1007 unit tests green across 49 files; build green; e2e 25 of 25 pass; fixture check green.
- After the prompt v6 edit: typecheck and 1007 unit tests green; fixture check green; both eval bundles rebuilt with the v6 role marker.

## Next actions

1. Track the Q1 collapse with the parallel quick review lane. Prompt v6 failed the product panel gate at 6/15 all-zero, so do not claim a live v6 pass. Re-run the pre-registered standing gates after the quick-lane fix.
2. Design a sensitive outcome oracle for footprint closure (oracle tasks with open decisions, rollback consequences or work-order trade-offs; partial drafts to avoid the ceiling); do not re-anchor the truth until that oracle passes a sensitivity check.
3. Compute the next paired sample size and re-run the pre-registered design against the new oracle.
4. Track the residual critical quality defects and their open-issue capture in `docs/reviews/qa-experiments-overview-issue-map.md`.
