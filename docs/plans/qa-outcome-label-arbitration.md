# Outcome-label arbitration plan: footprint closure (ticket #33 linkage)

Status: pre-registered 2026-12-22; amended 2026-12-22 for the study-kit sensitivity pilot; pilot executed 2026-12-22 and inconclusive because of a ceiling effect; owner accounted the outcome-label QA session as passed on 2026-12-22.
The pilot report is `docs/reviews/qa-outcome-label-pilot-results.md`.
The original 15-case draft set is deferred because the study kit provides tasks A and B, not the Preflight feature cases.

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

## Amendment 2026-12-22: study-kit sensitivity pilot (owner defaults)

The owner chose the defaults after analysis of the study kit (`nprecht/preflight-study-kit`, commit `f1c1740`):

- **OD-1 resolved:** use study-kit tasks A (`task-a-search`) and B (`task-b-settings`). The original 30-draft plan based on the 15 Preflight cases is not executable on this kit and is deferred. Pilot results validate the footprint-closure construct on the kit tasks; they do not directly re-anchor the 15 Preflight-case truths.
- **Draft set:** 8 matched pairs, 4 per task, 16 drafts total, in `docs/measurements/qa-outcome-labels-2026-12-22/drafts.json`. Each pair has a `full` draft with one footprint-closure clause and a `paired` draft with the identical base draft minus that clause. The four pairs use four footprint leaves: work order, settled decision, priority, named cross-component consequence.
- **Input:** the coding agent receives only the draft prompt. The briefing packet is not given to the agent. Drafts are authored from the kit briefings and include the kit open details; in the draft authoring the decoys and guardrail are kept in both conditions so the pair differs only by the footprint-closure clause.
- **Outcome labels:** `succeeded-first-send` means all four open details (`A1-A4` or `B1-B4`) are `MET`; `PARTLY` and `NOT MET` are not success. Decoy (`A5`/`B5`), guardrail (`G1`), package change and scoring errors are recorded separately. Clarification detected in the transcript takes precedence over a test outcome.
- **Agent environment:** `claude-opus-5-5`, effort `medium`, permission mode Auto, `CLAUDE_CODE_SAFE_MODE=1`, `CLAUDE_CODE_DISABLE_BUNDLED_SKILLS=1`, `ENABLE_CLAUDEAI_MCP_SERVERS=false`, `DISABLE_AUTOUPDATER=1`, 15-minute timeout per run, headless single prompt (`claude -p --permission-mode auto --output-format json`).
- **Sensitivity pilot:** run one run per draft on the 16 drafts, in the shuffled order stored in `pilot-key.json` with opaque run codes. Check outcome variance and whether footprint variants move hidden-test results before scaling.
- **Default measurements:** one run per draft; shipped quick prompt v4 (main/`e7d3867`), model `haiku`, effort `medium`, three quick calls per draft; pre-seeded npm cache for workspace setup; all workspaces and results outside the kit; manual review of every `NOT MET`, `PARTLY` and scoring error; artefacts under `docs/measurements/qa-outcome-labels-2026-12-22/`.
- **Network caveat:** the cloud agent CLI needs network access for model calls. "No network" is enforced only for package setup by pre-installing dependencies with `new-session.sh` before the agent starts; no task dependency downloads are needed during a run.
- **Kit features used:** `tasks/`, `hidden-tests/`, `reference-solutions/`, `scripts/new-session.sh`, `scripts/score.sh`, `scripts/summarise.mjs`, `scripts/verify-tasks.sh` only. The human-session, VS Code, questionnaire, blind-rating and condition-comparison scripts are not used.

## Pilot result (2026-12-22)

- All 16 agent runs scored 4 of 4 open details `MET`: full 8/8 and paired 8/8 `succeeded-first-send`.
- No discordant pairs; exact two-sided McNemar p = 1.000; 95% Wilson CI 67.6% to 100% for each arm.
- Decoys, guardrail `G1` and the package guardrail held in every run; no clarification, timeout, denial, scoring error or malformed reply occurred.
- The quick-lane manipulation check raised `changeReq` from 15 to 20 in 6 of 8 pairs (`p1` to `p3`); the named-consequence clause (`p4`) did not register.
- Agent cost was $3.1145; quick-lane cost was $0.0892; agent wall-clock median was 58.6 seconds.
- The outcome oracle hit a ceiling and produced no variance; the pilot fails its sensitivity check and does not test H-FC1.
- The re-anchoring rule does not fire; truth 20 for the three truth-risen cases stays unchanged.
- Decision: iterate on a sensitive outcome oracle; do not scale the two-task study-kit hidden-test design.
- Owner accounting (2026-12-22): the outcome-label QA session is passed.
  The pilot measured a ceiling, not a footprint-closure effect; truth 20 stays unchanged and the oracle iteration is carried forward.

## Blockers and next actions (2026-12-22)

- The pilot is complete and its raw artifacts are in `docs/measurements/qa-outcome-labels-2026-12-22/`.
- Next experiment: design tasks and hidden tests that respond to footprint closure, then rerun the paired design with a sensitivity gate and power analysis.
- No truth values change from this pilot.
