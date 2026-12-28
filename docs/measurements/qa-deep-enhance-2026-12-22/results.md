# Experiment results: QA deep-review and enhancement check (2026-12-22)

Intermediary measurement artifacts: branch `feat/prompt-eval-qa` at commit `faafc42`, under `docs/measurements/qa-deep-enhance-2026-12-22/`.

This summary covers the local Preflight deep-review loop for two less specific starting drafts (one per study-kit task), followed by a study-kit hidden-test check of the starting and enhanced prompts.

## Omitted requirements

- Task A (`A-start`): the two-character search threshold (A1). The draft does not say that zero or one character keeps the full list and filtering starts at two characters.
- Task B (`B-start`): the partial-update requirement (B2). The draft does not say that Save sends only the fields that changed.

## Intermediary artifacts

The files below live on branch `feat/prompt-eval-qa` at commit `faafc42`.

- `starts.json`: the two starting drafts and the omitted requirement per task.
- `reviews.json`: local deep-v7 deep review results, issues, questions, assumptions and usage (model `sonnet`, effort `medium`).
- `answers.json`: the user replies to every deep-review question; the replies supply the omitted ticket facts.
- `enhanced.json`: the enhanced prompts from `improvePrompt` fed with the draft, deep review and replies (improve prompt v3, model `sonnet`, effort `medium`).
- `quick-scores.json`: quick review scores of the four drafts (shipped quick prompt v4, rubric v3, model `haiku`, effort `medium`, 3 calls per draft).
- `drafts.json`: the four study-kit drafts (starting and enhanced, one pair per task).
- `runs/`: study-kit agent runs and hidden-test scores for the four drafts.

## Scripts

- `scripts/qa-deep-enhance.ts review` calls the local core `deepFeedback` with deep-v7 on each starting draft.
- `scripts/qa-deep-enhance.ts improve` calls `improvePrompt` with the recorded replies.
- The study-kit check uses `scripts/qa-outcome-pilot.ts` with `PILOT_OUT` pointing here and the study-kit `new-session.sh` and `score.sh`.

## Local deep-review costs

- Deep reviews: $0.0190 (task A) and $0.0125 (task B).
- Enhancements: $0.0109 (task A) and $0.0104 (task B).

## Study-kit hidden-test results

| Draft | Open details MET | Failing detail | Decoy | Guardrail | Package |
|---|---|---|---|---|---|
| A-start | 3/4 | A1 PARTLY | MET | - | unchanged |
| A-enhanced | 4/4 | none | MET | - | unchanged |
| B-start | 3/4 | B2 NOT MET | MET | MET | unchanged |
| B-enhanced | 4/4 | none | MET | MET | unchanged |

- The starting drafts fail exactly the omitted requirement: A1 (two-character threshold) is `PARTLY` on task A, and B2 (only changed fields) is `NOT MET` on task B.
- The enhanced prompts recover both missing requirements and pass all four open details, the decoy and the task B guardrail.
- Agent cost for the four runs was $0.9390; the deep review and enhancement calls cost $0.0528.

## Quick review scores

The shipped quick lane (prompt v4, rubric v3, haiku, medium, 3 calls per draft) returned a median weighted score of 88 on all four drafts:

| Draft | Median context | Median changeReq | Median successCriterions | Median score | Single-run range |
|---|---|---|---|---|---|
| A-start | 20 | 15 | 20 | 88 | 81 to 88 |
| A-enhanced | 20 | 15 | 20 | 88 | 88 to 100 |
| B-start | 20 | 15 | 20 | 88 | 88 only |
| B-enhanced | 20 | 15 | 20 | 88 | 88 to 100 |

- The quick score did not rise after the enhancement restored the missing requirements.
- Quick review is being improved in parallel by another agent; these scores are recorded as an observation and no quick review code changed in this session.

## Interpretation

- The deep reviewer did not ask about the omitted ticket requirements (A1 two-character threshold, B2 changed-fields-only contract).
  This is expected: the deep reviewer asks about technical implementation details that the draft or workspace leaves open.
  A requirement it cannot know from the material would be fabricated, so requirement gaps are out of scope for the deep reviewer.
- The deep-review questions mapped to five leaf attributes:
  - `functional: Input-output contract` (SKU matching, fields and rules);
  - `systemContext: Platform or environment fact` (where search runs);
  - `target: Integration point or new-code bound` (existing API helpers);
  - `taskContext: Current behaviour or existing parts` (current form and profile fields);
  - `successCriterions: Named test or check` (tests and proof of completion).
- The hidden-test recovery from 3/4 to 4/4 came from the ticket facts supplied in `answers.json`.
  Those answers acted as the workspace artifact carrying the omitted requirements, and the enhancement pass copied those facts into the improved prompt.
  The result therefore does not validate deep-review question targeting or disambiguation quality.

## Recommendation

Discard this check as evidence for deep-review question targeting.
The improve prompt pipeline recovered the requirements only after the answers supplied them.
