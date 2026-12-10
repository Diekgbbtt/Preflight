# Prompt eval cascade - master plan

Status: Step 0, Phase A and Phase A2 complete. Phase B in progress.

The mission: a cascade of change requirements for the prompt evaluation system (quick review, deep review, prompt rewriter), grounded in `docs/research/five-axis-literature-corpus.md`, ending in extensive measurement.
This plan is the single source of workflow truth.
Update it at every phase exit.

## Phase map and blocking edges

| Phase | Depends on | Exit artifact | Status |
|---|---|---|---|
| Step 0: land research state | - | one commit with the full research state, gates green | DONE (commit `1eec3e8`) |
| A: intake and routing | Step 0 | classification + routing decision in this plan | DONE |
| A2: critical diagnosis (conditional) | A | diagnosed root cause with evidence in this plan | DONE (L1/L2/L3 confirmed) |
| B: grounding and clarification (grill-with-docs) | A (and A2 if run) | persisted feature descriptions, operator macro directions | IN PROGRESS |
| C: route by fix profile (spec policy) | B | spec or amendments, tickets, assertions | blocked |
| D: impact maps | C | one persisted impact map per change requirement | blocked |
| E: attribute collection from literature | D | attribute enums + ambiguous-noun list persisted | blocked |
| F: implementation (tdd) | E | every cascade ticket green | blocked |
| G: measurement | F | persisted reports, resolved falsification gate | blocked |
| H: land, e2e, green light | G | operator green light | blocked |

Edges: B needs the A routing; E needs D's maps; F needs E's enums; G needs F; H needs G.
Phase A2 runs only if A classifies the work as needing diagnosis.

## Decisions (append-only)

- D0 (workflow, operator): no `dev` branch exists locally or on origin.
  The operator chose `main` as the integration branch.
  The cascade branch `feat/prompt-eval-cascade` is cut from main tip `95d754f`.
  Phase H merges back into `main` and rebuilds the stack from it.
- D1 (landing policy, operator): three-way merge for the 10 files changed on both sides since the research base, not a wholesale copy.
- D2 (landing base): the research tree was cut at main commit `e0913cd` (2026-12-07, PR #100 merge).
  Verified by matching every research-untouched file against main history and by the absence of research-only dirs at that commit.
- D3 (carry-over sets): plain-copy the 20 research-only artifacts plus 5 research-modified files main did not touch (`core/src/types.ts`, `core/test/gate.test.ts`, `core/test/review-corpus.jsonl`, `core/test/__snapshots__/quickPrompt.test.ts.snap`, `extension/test/instructionFiles.test.ts`).
- D4 (stale legacy): `extension/src/promptService.ts` and its test are byte-identical to the base and were deleted in main by the #113 legacy-deep-path cleanup.
  Not carried over; the research tree's references to them live in files main has since updated.
  No reference remains after the merge.
- D5 (merged field model): deep lane follows main's #91 folding - no `contextGaps` field anywhere - plus the research's `ready` flag in `DEEP_REPLY_SCHEMA`, `DEEP_OUTPUT_SCHEMA`, `DeepReview` and `parseDeepReview`.
- D6 (deep prompt version): both sides had bumped to `deep-v4` for different texts.
  The merged text is new, so `DEEP_PROMPT_VERSION = "deep-v5"` with its hash recorded in `deepPrompt.test.ts`.
  All three released hashes (`deep-v2`, `deep-v3`, `deep-v4`) keep main's recorded values.
- D7 (assumptions cap): parser keeps main's unbounded assumption list (the #91 folding makes one list carry both assumed and missing information), prompt still instructs at most 5.
  The research's `MAX_ASSUMPTIONS`/`MAX_GAPS` constants are dropped with the field.
- D8 (panel test stub): the stub keys the deep branch on `no prose`, a marker unique to the deep system prompt.
  The old `assumptions` marker broke because the landed v3h quick rubric mentions assumptions in a few-shot example.
- D9 (quick rubric wording): where main and research reworded the same `QUICK_SYSTEM` opening lines, the research's v3h wording wins (`prompt specifications`, `lowers target`, `0-20` scale line), because the landed rubric body is the research's five-axis text.
- D10 (harness signature fix): six research-harness call sites moved to the merged three-arg `buildReviewRequest(prompt, model, ctx)`.
  `scripts/` stays outside the main tsconfig (the repo's established pattern); its pre-existing type looseness (implicit any, async `fileExists` stubs, `contextGaps` reads in the older five-axis script) is recorded as a residual item, not refactored now, so new measurements stay comparable with the recorded baselines.

## Step 0 record

- Branch: `feat/prompt-eval-cascade` off main `95d754f`, in worktree `/Users/diekgbbtt/.local/share/opencode/worktree/5a1ad7/feat/prompt-eval-cascade`.
- Landing commit: `1eec3e8` (75 files changed).
- Gates at commit time: `npm run typecheck` green, `npm test` 994/994 green across 47 files, `npm run build` green.
- Snapshot discipline: only `core/test/__snapshots__/deepPrompt.test.ts.snap` was regenerated deliberately, with the diff eyeballed as exactly the intended merge (five-part checklist in, four-axis rubric block out, `ready` in, `contextGaps` out).
- Appendix C inventory: all expected core artifacts are present in the commit, plus `docs/measurements/five-axis-2026-12-07` which the comparison surfaced.
- Known carry-over defects from the research close (Appendix B list) remain open and are Phase G re-measurement items.

## Phase A record

Classification (exit artifact):
- Profile: global feature cascade, not a narrow local fix.
  It spans `QUICK_SYSTEM`, the reply schema, `parseDimensions` cross-check, the gate weights, the deep lane, the rewriter template, the quick notes, `RUBRIC_VERSION` and the eval harness.
- Routing: Phase A2 ran before Phase B.
- Intake operator questions: none needed; no workflow or macro ambiguity blocks Phase B.

## Phase A2 record (diagnosis)

Method: `/Users/diekgbbtt/.agents/skills/diagnosing-bugs/SKILL.md`, applied to a model-behavior pathology, so the tight loop is the standing research harness, not a unit test.

Loop (Phase 1-2 of the skill):
- Deterministic red: `node <tmp>/debug-v3h-collapse.mjs replay` reproduces the recorded edit-vague it1 all-zero symptom from `docs/measurements/grader-pathology-2026-12-09/out-v3h.json` without an LLM.
- Live red/green-capable: `probe --text it1 --runs 3` reports all-zero 0/3, `probe --text guessed --runs 2` reports successCriterions 20.
  Both standing regression gates hold on the landed branch.
- The probe first exposed a real landing incoherence: the research harness still called the pre-#113 four-arg `buildReviewRequest(prompt, mode, model, ctx)`.
  The merged signature is `(prompt, model, ctx)`, and the guard rejected model "quick".
  tsconfig does not include `scripts/`, so the unit gates could not catch it.
  Fixed all six call sites in `scripts/grader-pathology/quick-review.ts`, `scripts/eval-five-axis.ts`, `scripts/debug-v3h-collapse.ts`, `scripts/eval-grader-pathology.ts`.
  Recorded as D10 below.

Diagnosed root cause (Phase 3 evidence, from the persisted reports and the live probes):
1. L1 confirmed - the ticket's captured root cause stands.
  The grader-side deficit decomposes onto countable anchors (scope -45, proof -25 of a -130 total; scope plus proof carry 54 percent), and the literature grounding re-attributes compression to anchor-truth under-determination, not to a documented judge pathology (grader-pathology-results.md lines 179-195, five-axis-literature-grounding.md lines 75-79).
  REC-A4 independently documents systematic context under-scoring by LLMs.
  The rubric already states a counting rule ("count the attributes named in its anchors") but nothing enforces it, and the recorded phantom proof credit is exactly a counting-rule violation.
  The ticket's mechanism (emit attribute labels, cross-check the integer against the count) is the direct structural fix.
2. L2 confirmed in code - `core/src/patterns.ts` yields quick notes from literal word classes (`VAGUE_VERBS` includes change, update, improve; `BROAD`, `SUBJECTIVE`).
  This is the rigid-literal mechanism the quick notes requirement replaces.
3. L3 confirmed in code - the deep prompt's process checks the five parts uniformly, has no relevance discrimination and no lowest-weighted-axis targeting.
  The `ready` flag exists but nothing consumes the quick score.

No contradiction with the captured root cause, so no re-route.
Phases 5-6 of the skill (regression test at a seam) belong to Phase F, where seams are agreed with the operator.

## Decisions (append-only, continued)
