# Outcome-label arbitration plan: footprint closure (ticket #33 linkage)

Status: pre-registered 2026-12-22; not executed.
Execution is blocked by the Claude CLI credit balance and by one owner decision (the task sandbox).

## Question

Does the footprint-closure ground of the `changeReq` top predict real coding-agent outcomes, and should the `changeReq` truth for drafts that gain it stay at 20 or re-anchor to 15?

The cascade results reused the v3h top truths.
Six mid and strong cases leaned under by one step at `changeReq` 15 against truth 20, all on the footprint-closure ground: `edit-strong`, `answers-amend`, `gaps-fold`, `rules-benchmark`, `fewshot-rewrite` and `delegation-strong`.
The v3h truth explicitly raised three cases from 15 to 20 because of footprint closure: `gaps-fold` (settled reroute decision), `rules-benchmark` (explicit work order) and `fewshot-rewrite` (settled 2+2 composition).
That truth was authored from rubric rules, not validated against agent outcomes.
The literature grounding records that LLM-judge scores track execution outcomes poorly and that the gate's predictive validity is unmeasured until R3 runs.

## Hypotheses

- H-FC1: matched drafts with a footprint-closure leaf (a named consequence, a settled or delegated decision, a work order, a rollback path or a priority) have a higher first-send success rate under a real coding agent than the same drafts without it.
- H-FC2: across the validated cases, first-send success is monotone with the `changeReq` band; the 20 band outperforms 15, and 15 outperforms lower bands.
- H0: footprint closure has no measurable outcome benefit.

## Draft set (30 drafts)

Start from the 15 validated drafts in `scripts/five-axis-cases.jsonl`.
For each source draft, create one paired variant:

- If the source draft contains a footprint-closure leaf, remove or neutralize that leaf while keeping the task intent and every other clause identical.
- If the source draft contains no footprint-closure leaf, add one footprint-closure sentence that fits the same task, without changing any other clause.

This yields 15 full drafts and 15 paired variants, 30 drafts in total.
Each record carries `id`, `pairId`, `caseId`, `condition` (`full` or `paired`), `footprintClosurePresent` (`true` or `false`) and the draft text.
The three truth-risen cases stay in both conditions so their 20-anchor truth is tested directly.
Authoring the paired variants is part of the execution task and is frozen before any live call.

## Task sandbox (owner decision OD-1)

Each draft must name a task whose success is decidable by an automated test command in a pinned starting state.
The sandbox, base repository and hidden acceptance tests are an owner decision because they determine task difficulty, cost and leakage risk.

Requirements for the sandbox:

- A pinned starting commit or fixture repository, copied fresh for every agent run.
- One hidden acceptance test command per draft task, not visible in the prompt.
- No network access during the run.
- An isolated home and workspace so runs cannot contaminate each other.

## Agent run protocol

- Agent: Claude Code CLI with a fixed model, CLI version and thinking effort recorded per run.
- Each draft is sent once as the first prompt to a fresh sandbox copy, with no human clarification.
- Timeout: 15 minutes per run; the agent keeps its normal file and test tools.
- Record the transcript, exit code, changed-file list, test command result and usage cost.
- Run order is shuffled and the condition is hidden from the labeler.

## Outcome labels

- `succeeded-first-send`: the agent completes the change on the first send, exits cleanly, and the hidden acceptance test command passes, with no clarification question asked before completion.
- `needed-clarification`: the agent asks the user for missing information before completing the task, or stops without completing because an answer is missing.
- `failed`: the run times out, errors, makes no change, or leaves the acceptance test failing for any other reason.

Pass and fail are read from the test command and process exit; clarification is read from the transcript.
A second rater blind to the condition labels a sample of transcripts, and disagreements are reported with Cohen's kappa and resolved before analysis.

## Quick-lane scoring of the drafts

Before the agent runs, score all 30 drafts with the quick lane three times each.
Record the per-top medians, weighted total, emitted labels, cross-check outcome and prompt version.
The scoring run and the agent runs are independent observations.

## Analysis and re-anchoring rule

Primary analysis: paired comparison of `succeeded-first-send` between the full and paired drafts, using an exact McNemar test (two-sided, alpha 0.05), reported with the paired difference and 95 percent confidence interval.

Secondary analysis: success rate by `changeReq` band and by footprint-closure presence; report whether the 20 band beats 15, and whether the quick score predicts first-send success (descriptive AUC; no gate claim).

Decision rule:

- Retain the truth 20 for the footprint-closure cases if the paired difference is positive and the exact McNemar test has p < 0.05.
- Re-anchor the truth for the three truth-risen cases from 20 to 15 if the paired difference is at or below 0, or if the 95 percent confidence interval upper bound is below +15 percentage points.
- Otherwise declare the result inconclusive and extend the sample by 15 further pairs before changing any truth.

A truth change requires its own rubric version bump and a re-run of the affected truth file; the prompt and rubric are not edited during this session.

## Cost, artifacts and limits

- 30 agent runs plus 90 quick-lane calls are billable; the exact cost is recorded from the CLI usage fields.
- Raw artifacts go to `docs/measurements/qa-outcome-labels-<date>/`: drafts, run logs, labels, quick scores and the analysis output.
- Single agent model, single day, one sandbox; no cross-model replication, disclosed.
- Task sandbox, draft set and decision rule are frozen before the first live call.

## Blockers and next actions (2026-12-22)

- The Claude CLI account currently fails model calls with `Credit balance is too low`; no agent or quick-lane calls were made.
- Owner decision OD-1 (sandbox, base repository, hidden acceptance tests) is open.
- After OD-1 and restored credits, freeze the 30-draft set, run the quick scoring and the agent session, and apply the decision rule above.
