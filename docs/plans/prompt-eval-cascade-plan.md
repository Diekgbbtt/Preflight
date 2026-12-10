# Prompt eval cascade - master plan

Status: Step 0 complete, Phase A in progress.

The mission: a cascade of change requirements for the prompt evaluation system (quick review, deep review, prompt rewriter), grounded in `docs/research/five-axis-literature-corpus.md`, ending in extensive measurement.
This plan is the single source of workflow truth.
Update it at every phase exit.

## Phase map and blocking edges

| Phase | Depends on | Exit artifact | Status |
|---|---|---|---|
| Step 0: land research state | - | one commit with the full research state, gates green | DONE (commit `1eec3e8`) |
| A: intake and routing | Step 0 | classification + routing decision in this plan | IN PROGRESS |
| A2: critical diagnosis (conditional) | A | diagnosed root cause with evidence in this plan | pending routing |
| B: grounding and clarification (grill-with-docs) | A (and A2 if run) | persisted feature descriptions, operator macro directions | blocked |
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

## Step 0 record

- Branch: `feat/prompt-eval-cascade` off main `95d754f`, in worktree `/Users/diekgbbtt/.local/share/opencode/worktree/5a1ad7/feat/prompt-eval-cascade`.
- Landing commit: `1eec3e8` (75 files changed).
- Gates at commit time: `npm run typecheck` green, `npm test` 994/994 green across 47 files, `npm run build` green.
- Snapshot discipline: only `core/test/__snapshots__/deepPrompt.test.ts.snap` was regenerated deliberately, with the diff eyeballed as exactly the intended merge (five-part checklist in, four-axis rubric block out, `ready` in, `contextGaps` out).
- Appendix C inventory: all expected core artifacts are present in the commit, plus `docs/measurements/five-axis-2026-12-07` which the comparison surfaced.
- Known carry-over defects from the research close (Appendix B list) remain open and are Phase G re-measurement items.

## Phase A record

Pending: classification and routing decision.
