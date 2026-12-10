# Assertions - system "the prompt evaluation cascade"

**Source:** `docs/plans/prompt-eval-cascade-spec.md`
**Seams under assertion:** the five confirmed seams - the quick prompt seam, the reply parser seam (with the count cross-check), the gate seam (weighted formula and freshness), the notes corpus seam, the deep lane seam.
Mechanised per the catalogue: contract predicates as integration-tier tests, walkthrough predicates as e2e-tier tests; none enter the red/green unit loop.

## Contract predicates (integration)

- C1 - reply parser, success shape: given a layered reply whose tops are context 20, changeReq 15, successCriterions 20, whose details are all valid 0-20 step-of-5 integers, and whose attribute labels list one string per detail, at the reply parser seam, exercising the success semantic, the contract yields a report with the weighted total 88 ((20 + 2x15 + 20) x 1.25 = 87.5, rounded half-up), the level clear, and six label arrays; no flag and no rejection.
- C2 - reply parser, one-step tolerance: given a reply whose reported top differs from its count-derived band by exactly one step (5 points on the 0-20 scale), at the reply parser seam, exercising the boundary semantic, the contract yields a report carrying the flag with both integers; the score is not rejected.
- C3 - reply parser, rejection: given a reply whose reported top differs from its count-derived band by two steps (10 points), at the reply parser seam, exercising the outlier semantic, the contract yields no score report and a rejection reason naming the offending top and both integers.
- C4 - reply parser, malformed and partial: given replies missing one top, missing one detail, carrying a non-step integer, carrying an out-of-range integer, or carrying no JSON object, at the reply parser seam, exercising the malformed semantic, the contract yields no score and no crash for each of the five inputs.
- C5 - reply parser, additive labels: given a layered reply without the attribute-label field, and one with a non-array label value, at the reply parser seam, exercising the empty-valid and malformed semantics, the contract yields a valid report in the first case and drops the bad label array in the second; neither rejects the score.
- C6 - weighted formula, exact totals: given tops (20, 20, 20) the formula yields 100; given (0, 20, 0) it yields 50; given (20, 0, 20) it yields 50; given (0, 0, 0) it yields 0, at the gate seam, exercising the success and boundary semantics, the contract yields exactly these totals with levels clear, needs-work, needs-work, vague respectively under the unchanged 80/55 thresholds.- C7 - freshness across the version bump: given a stored score stamped with the previous `RUBRIC_VERSION` and the current draft text, at the gate seam, exercising the stale-input semantic, the contract yields not-fresh, so the gate requests a new quick call instead of gating on the stale score.
- C8 - notes lexicon, clarify and pass: given a draft whose ambiguity is expressed by an ambiguous noun from the literature-derived lexicon that the old vague-word list did not contain, and a precise draft that contains an old-list word in an unambiguous reading, at the notes corpus seam, exercising the clarify and pass semantics, the contract yields a clarifying note for the first and no note for the second, with no model call.
- C9 - deep request, score input: given a deep request with the latest fresh quick score, and one without any quick score, at the deep lane seam, exercising the success and degradation semantics, the contract yields a deep prompt that renders the score section in the first case and omits it without error in the second.
- C10 - trace, distinct outcomes: given one rejected reply, one flagged reply and one accepted reply, at the trace seam, exercising the ordering semantic, the contract yields three distinguishable trace events, each carrying mode, model, prompt hash and, for the rejected and flagged events, the offending top with its count-derived band; a trace failure never fails the review.

## Walkthrough predicates (end-to-end)

- E1 - quick review displays and gates on the weighted score.
  Grounds: user stories 1, 2, 6, 7, 21, 22.
  Entry seam: the panel's typing pause.
  Input: the draft text "After any edit to the draft, keep the deep review readable and its open questions answerable and skippable." typed into the panel.
  Live edge: the model provider boundary; the fake Claude CLI stands in for the real claude CLI and answers in the layered contract with tops (10, 15, 5), details (10, 0, 15, 0, 15, 5) and one label per detail.
  Path: panel pause timer fires, quick review starts through the layered profile, the reply parses through the cross-check, the score persists into reviews storage, the webview receives the score state.
  Terminal: the panel shows the three tops (10, 15, 5) and the weighted total 56 ((10 + 2x15 + 5) x 1.25 = 56.25, rounded half-up), the level needs-work, and exactly one persisted quick review record for the draft hash with rubric version v3.
  Observed: the webview score state read back, and the persisted reviews record read from the reviews store.
- E2 - deep review targets the weakest top and never re-asks.
  Grounds: user stories 8, 9, 10, 11, 13.
  Entry seam: the panel's deep review action on the same task after E1's quick review.
  Input: the same draft; the recorded answer "the deep review list stays readable after edits" recorded for the first deep round's question.
  Live edge: the fake Claude CLI, answering with one question in round one and no questions plus ready true in round two.
  Path: deep review round one persists one question with its options; the user answers; the answer records into the Q&A history; deep review round two assembles the bundle with the Q&A and the fresh quick score; the prompt carries the targeting chain and the settled-ground rule.
  Terminal: the reviews store holds exactly two deep review records for the task, the questions store holds one answered question with one answer event and no re-asked duplicate, and the second record's ready flag is true.
  Observed: the questions store queried by draft id, and the reviews store queried by draft id.
- E3 - rewrite applies with no placeholders.
  Grounds: user stories 14, 15, 16, 17, 18.
  Entry seam: the panel's improve action after E2's answered question.
  Input: the same draft and the recorded answer from E2.
  Live edge: the fake Claude CLI, answering with a rewrite that contains the three labeled sections and no placeholder.
  Path: improve gating passes because one question is answered; the rewrite request carries the answers and the four concepts; the reply parses; the user applies it.
  Terminal: the panel text equals the rewrite output with the sections Context:, Change:, Success criterions:, the string "[" absent from the applied text, and exactly one improved-prompt record persisted for the task.
  Observed: the panel draft text read back through the webview state, and the improved-prompt record read from the reviews store.
- E4 - send gate consumes the fresh weighted score.
  Grounds: user stories 21, 23.
  Entry seam: the panel's send action with gateSending enabled.
  Input: the draft from E1 with the layered quick score at total 56 (below the 65 threshold).
  Live edge: the fake Claude CLI answering the fresh quick call within the send deadline.
  Path: send re-checks freshness, requests a fresh quick score because the stored one is stale for the current draft, gates on the fresh weighted score, and asks for confirmation.
  Terminal: exactly one confirmation reason citing the threshold, no send record created before the user confirms, and one send record created after confirming.
  Observed: the webview confirmation message and the sends store queried by draft id.

## Coverage map

Stories 1-2: C1, C3, E1. Stories 3-4: C1, C8 (grounds and named tests enter the leaf enums the prompts render; the enums' content is Phase E data verified at the prompt seam). Story 5: E1 (the collapse text is the standing regression input). Stories 6-7: C6, E1. Stories 8-11, 13: C9, E2. Story 12: E2 (impact-first lives in the deep prompt text pinned at the deep seam). Stories 14-18: E3. Stories 19-20: C8. Stories 21-22: C7, C10, E4. Story 23: ticket 07's harness measurement, reported in Phase G. Story 24: ticket 07's proxy metric, reported in Phase G. Story 25: the prompt seam tests mechanised per ticket.
