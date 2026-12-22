# QA deep-review and enhancement artifacts (2026-12-22)

This directory holds the local Preflight deep-review loop for two less specific starting drafts (one per study-kit task), followed by a study-kit hidden-test check of the starting and enhanced prompts.

## Omitted requirements

- Task A (`A-start`): the two-character search threshold (A1). The draft does not say that zero or one character keeps the full list and filtering starts at two characters.
- Task B (`B-start`): the partial-update requirement (B2). The draft does not say that Save sends only the fields that changed.

## Artifacts

- `starts.json`: the two starting drafts and the omitted requirement per task.
- `reviews.json`: local deep-v7 deep review results, issues, questions, assumptions and usage (model `sonnet`, effort `medium`).
- `answers.json`: the user replies to every deep-review question; the replies supply the omitted ticket facts.
- `enhanced.json`: the enhanced prompts from `improvePrompt` fed with the draft, deep review and replies (improve prompt v3, model `sonnet`, effort `medium`).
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
