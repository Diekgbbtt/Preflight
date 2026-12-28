# Five-axis rubric evaluation and improvement

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/five-axis-2026-12-07/`.

Date: 2026-12-07. Branch: `eval/five-axis-rubric`. Runner: live Claude CLI, haiku, thinking effort medium.

## What changed in the product

- Rubric v2 (`RUBRIC_VERSION`, core/src/schema.ts): five axes, 0-20 each in steps of 5, summed to 0-100. Axes: context, change request (`changeReq`), target, scope, success criterions (`successCriterions`). The parser accepts only this key set; the levels (80/55) and the send gate are unchanged.
- Quick prompt v3 (core/src/review.ts): carries rubric v2 and five-key examples. The retired "action" and "done" anchors are gone.
- Deep prompt v4 (core/src/deepPrompt.ts): the numeric rubric is gone from the deep system prompt. It now carries a five-part checklist in the PROCESS block, a question-over-issue preference, and the `ready` exit signal. Deep never scores.
- Deep reply shape gains `"ready": true|false`. The parser treats a missing field as unset, so v2-era records stay loadable.
- Parser caps now match the prompt's promise: at most 3 issues, 5 assumptions, 5 context gaps in a deep review (the Infinity caps are gone).
- Glossary (CONTEXT.md) and architecture notes (docs/ARCHITECTURE.md) updated for the axis rename. The rule tier keeps its four dimensions and its 0-25 anchors.

## Migration notes

- `ScoreReport.dimensions` is now the five-axis record; stored v1 scores keep their shape on disk but `isFreshScore` rejects them because `RUBRIC_VERSION` moved to v2. Stale scores re-score on the next quick review.
- The rule tier (core/src/analyze.ts) still scores four rule dimensions. Tier-1 and quick-lane totals are both 0-100 but come from different anchors until the rule tier is re-anchored (ticket #90 territory).
- Tests that pinned the four-key contract were updated: review-corpus.jsonl, gate.test.ts, review.test.ts, deepPrompt.test.ts snapshots, panel.test.ts stub CLI.

## Method

- Cases: scripts/five-axis-cases.jsonl. Eleven feature-request drafts on Preflight itself, derived from the open issue bank: #102 plus #103 (task catalog and atomic delete), #99 (deep feedback survives edits), #98 (amend or delete answers), #91 (fold gaps into assumptions), #90 (rule suggestions on the benchmark), #88 (few-shot pairs for the rewrite), plus two probes: a guessed file path and an explicitly delegated strong draft.
- Ground truth: scripts/five-axis-truth.json. Each axis score counts the rubric attributes present in the draft, with per-axis rationale. No injection and no non-English cases, per the evaluation contract.
- Production emulation: the quick lane sees the draft, the rule findings, the top-level file entries and the recently changed files, exactly as WorkspaceIndex.notes() feeds it. The deep lane additionally loads CLAUDE.md plus the design docs ARCHITECTURE.md, USAGE.md and CONTEXT.md through the real instruction loader with `designFileNames` set, and resolves `@` references through the real prompt-files source. Settings equivalent: `includeCode: "workspace"`, `designFileNames: ["ARCHITECTURE.md", "USAGE.md", "CONTEXT.md"]`.
- Metrics: Task Success Rate only, per the framework choice. A case passes when at least 3 of 5 axis scores match ground truth within one step (+/-5). No rationale field is emitted, so the attribute-accuracy proxy metric is unavailable by design.
- Baseline reference: the v1 four-axis quick system extracted from ref `e0913cd`, with its scores mapped onto the new axes (target to target, action to changeReq, scope to scope, done to successCriterions; context has no v1 counterpart).

## Iteration log

| Iteration | Change | TSR | context | changeReq | target | scope | successCriterions |
|---|---|---|---|---|---|---|---|
| iter0 | rubric v2 as designed, 1 run | 10/11 | 0.82 | 0.91 | 0.91 | 0.73 | 0.36 |
| iter1 | count-the-attributes anchor rewrite, 1 run | 9/11 | 0.82 | 0.82 | 0.91 | 0.64 | 0.55 |
| iter2 | added an outcome-first clear example without file names, 3 runs per case | 11/11 | 0.82 | 1.00 | 0.91 | 0.73 | 0.36 |
| iter3 | decidable attribute definitions (context builds-on, scope kinds, proof counting), 3 runs per case | 11/11 | 0.91 | 1.00 | 1.00 | 0.55 | 0.45 |
| iter4 | outcome-phrasing rule for proof, pinned-behaviour rule for scope 20, 3 runs per case | 11/11 | 0.82 | 1.00 | 1.00 | 0.64 | 0.45 |
| iter5 | worked counting example with per-axis traces, 3 runs per case | 9/11 | 0.82 | 0.91 | 0.82 | 0.64 | 0.36 |
| iter6 | conditional pipeline and conditional-proof anchors, 3 runs plus a 5-run stability check | 10/11 | 0.82 | 0.91 | 0.73 | 0.64 | 0.27 |
| sonnet check | iter4 prompt on sonnet, 1 run | 11/11 | 0.91 | 1.00 | 1.00 | 0.55 | 0.45 |
| iter7 | full decision-making reading restored in scope (shipped), 3 runs per case | 11/11 | 0.91 | 1.00 | 1.00 | 0.55 | 0.45 |

iter5 regressed and was reverted. iter6 failed the 5-run stability check (edit-strong 1/5 worst-run, successCriterions 0.27) and was reverted. The sonnet check reproduces the scope and successCriterions residual on a different model, which proves the residual is rubric-bound, not grader-model-bound. The shipped prompt is iter7: TSR 11/11 with worst-run matching over 3 runs per case, which meets the stopping rule. iter7 restores the full decision-making reading (an open choice the draft settles or hands to the agent) that iter3 had overcorrected to work-process decisions only.

Ground-truth corrections during the loop: answers-amend and gaps-fold were first credited proof they do not contain, then re-scored under the outcome-phrasing rule; catalog-mid gained context 15 (it references existing parts) and successCriterions 15 (a countable restore outcome); guessed-file gained successCriterions 20 (a named test). The rule changed first each time; the truth followed the rule, not the model's errors.

## Findings

- The grader under-scores strong feature drafts in both rubric versions. Under v1 mapping the same drafts score 40-55 (edit-strong 40, catalog-strong 50); the failure is grader-side, not only anchor-side.
- The cap rule works as designed: guessed-file caps target at 15 in every iteration, and the deep lane asks where the named file should live instead of confirming it.
- The examples drive changeReq and target. Adding the outcome-first clear example without file names lifted changeReq to 1.00; target followed the decidable "surface and what changes there" wording to 1.00.
- The scope and successCriterions top anchors stay under-determined for the grader class on both models. Their 20s rest on judgments the anchor text states but graders apply inconsistently: settled product decisions counting as scope, a pinned unchanged behaviour lifting scope to 20, and outcome-phrased clauses counting as proof. A worked example with per-axis traces regressed TSR, so traces in the system prompt are not the fix either.
- The stopping rule (at least 3 of 5 axes match for every case) is too lenient to separate a good grader from a mediocre one: it passes with a worst-axis match rate of 0.45. The per-axis rates are the real bar, and the framework's 90 percent gate is not met for scope and successCriterions.
- Variance: identical runs move individual axes by one to two steps (edit-strong context spanned 10 to 20 within one iteration). Worst-run matching absorbs it for the pass rule; it is too large for level-edge decisions (catalog-mid sits at 35 to 60 across iterations).

## Deep-lane observations (deep-v4, qualitative)

- The deep lane grounds its questions in the design docs. On catalog-strong it asks whether wiring panel persistence belongs in the task, because ARCHITECTURE.md states the panel does not yet persist drafts, Q&A, reviews or sends. That is a fact of this repository, not a hallucination.
- `ready` behaves as designed: false while open decisions remain, and the deep lane treats delegation as an open decision rather than a guess. On edit-strong it asks what "skippable" means, which the material does not define.
- Cross-lane tension is expected and healthy: the quick lane scores edit-strong 80 (clear) while the deep lane holds three questions. The lanes see different material, and the send gate remains the quick lane's decision.

## Residuals and follow-ups

- Residual axis accuracy on the shipped prompt: scope 0.55, successCriterions 0.45 (worst-run of 3), model-independent per the sonnet check. The next lever is not a model bump and not more wording: it is either accepting a lower-calibrated top anchor for these two axes, or a labeled outcome set that can arbitrate the 20 anchors directly (ticket #33).
- The rule tier still scores four dimensions (core/src/analyze.ts). Re-anchoring it to the five axes belongs to ticket #90, together with the benchmark.
- The thresholds 80 and 55 remain inherited. This run's ground truth is the first labeled set that can fit them: fit for precision of "clear means first-send success" at fixed recall before changing the constants.
- Variance: individual axes move by one to two steps between identical runs. Worst-run matching absorbs it for the pass rule; it is too large for level-edge decisions (catalog-mid sits at 35 to 60 across iterations).
- The git-diff and session-slice context sources are not part of this emulation; the manifest reports them honestly, and the drafts under test do not reference uncommitted work.

## Validation summary

Final state (iter7 prompt, 3 runs per case, worst-run matching): TSR 1.0 (11/11). Per-axis worst-run match rates: context 0.91, changeReq 1.00, target 1.00, scope 0.55, successCriterions 0.45. Level agreement on the five strong drafts: catalog-strong 60 model vs 90 truth (needs-work vs clear), edit-strong 75 vs 95 (needs-work vs clear), delegation-strong 75 vs 85 (needs-work vs clear), answers-amend 50 vs 80 (vague vs clear), gaps-fold 40 vs 75 (vague vs needs-work). The grader compresses strong drafts toward the middle: the pattern to watch in production telemetry.

