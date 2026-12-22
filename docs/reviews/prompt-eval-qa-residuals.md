---
artifact: qa-residuals-report
version: "1.0"
created: 2026-12-22
status: passed (owner accounting 2026-12-22)
---

# QA residuals report: the four carried items after Phase H

## Summary

| Item | Change landed | Deterministic verification | Live verification |
|---|---|---|---|
| Sentence-granular fixture integration | Fixtures v1.1: 9 fragment states fixed; `--check-fixtures` gate added | Pass (8 trajectories, 29 states) | Trajectory re-run pending |
| Bimodal collapse on imperative one-liners | Quick prompt v5: imperative one-liner framing in both places; panel probe added | Unit snapshot and prompt tests pass; fake-CLI probe passes | Prompt v5 live checks pending; quick review lane being improved by parallel agent |
| Outcome-label re-anchoring of footprint closure | Pre-registered arbitration plan (`docs/plans/qa-outcome-label-arbitration.md`); study-kit sensitivity pilot executed | Pilot ran 16 agent runs and 48 quick-lane calls; all valid; 16/16 succeeded, ceiling | QA session accounted as passed (owner, 2026-12-22); no truth change; report in `docs/reviews/qa-outcome-label-pilot-results.md` |
| Benchmark cross-prompt latency design | New benchmark design: own-contract parsing, warm-up excluded, validity explicit | Fake-CLI run passes: validity 3/3 both variants | Live benchmark run pending |

Owner accounting (2026-12-22): the QA residuals session is passed, including the outcome-label QA session.
The quick review lane is being improved in parallel by another agent.
The prompt v5 live probes, trajectory suite and quick benchmark remain unexecuted; the pre-registered checks are in `docs/plans/prompt-eval-qa-measurement-plan.md`.
The supplementary deep-review and enhancement check is recorded in section 5 and in `docs/measurements/qa-deep-enhance-2026-12-22/`.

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

Quick prompt v5 adds two framing statements and removes the ambiguous "Empty input has zero dimensions" sentence:

- The top framing paragraph now says a short imperative sentence inside `<prompt>` is a complete draft, gives two out-of-domain examples, forbids returning zeros because the draft is short or addressed to a coding agent, and states that only an empty draft has zero dimensions.
- The injection guard now says an imperative sentence inside `<prompt>` is the user's request to a coding agent, not an instruction to the reviewer, and must be graded normally.

The rubric bands, labels and examples are unchanged, so no truth re-derivation is triggered.
`QUICK_PROMPT_VERSION` is bumped from v4 to v5, the pinned snapshot is updated, and a prompt seam test states the new contract.
`scripts/debug-v3h-collapse.ts` now probes the five imperative one-liners through `--product --text panel`, parses the layered reply with `parseLayeredScore`, reports the weighted total and flags unparsable or cross-check rejections.
The probe structure passed a fake-CLI smoke run (`all-zero 0/5 across 5 texts`), but that is not a model result.
The live gates are 0 all-zero replies of 15 on the panel probe, 0 of 3 on the v3h it1 probe, and `successCriterions` 20 on both proof-probe runs; the commands are in the QA measurement plan.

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
- The design brief version pin now reads `QUICK_PROMPT_VERSION v5`.
- Deterministic gates at session close: typecheck green; 1007 unit tests green across 49 files; build green; e2e 25 of 25 pass; fixture check green.

## Next actions

1. Carry the prompt v5 live probes, t0 suite, trajectory suite and quick benchmark to the parallel quick review lane; run them before any prompt v5 live claim.
2. Design a sensitive outcome oracle for footprint closure (oracle tasks with open decisions, rollback consequences or work-order trade-offs; partial drafts to avoid the ceiling); do not re-anchor the truth until that oracle passes a sensitivity check.
3. Compute the next paired sample size and re-run the pre-registered design against the new oracle.
4. Track the residual critical quality defects and their open-issue capture in `docs/reviews/qa-experiments-overview-issue-map.md`.
