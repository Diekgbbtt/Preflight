# Decision: grounded options for lookup questions

Ticket: [#16](https://github.com/Diekgbbtt/Preflight/issues/16). Status: proposed. Date: 2026-11-24, revised 2026-11-28 for reading B.
Builds on: the #18 evaluation ([`deep-feedback-code-access.md`](deep-feedback-code-access.md), #62).

## Question

#16 ("Agentic tool for writing question:[options] list") means **reading B** ([ticket author's comment](https://github.com/Diekgbbtt/Preflight/issues/16#issuecomment-7215283723)). The deep reviewer optionally writes its questions through a tool, and a symbolic layer validates them before they reach the questions panel.

Most of this exists already:

| #16 (reading B) | Lane 2 |
|---|---|
| Optional questions | The deep prompt allows 0 to 3 questions and says "never fill a limit" (#59) |
| `question:[options]` | `questions: [{ question, why, options }]` in `DEEP_REPLY_SCHEMA`, at most 3 options |
| Symbolic validation layer | `parseDeepReview` (types and limits), then `Question` records (#64) |
| Questions panel | `deepReviewView` (#65), then the panel (#15) |

This document asks one thing: can the validation layer improve a question's options without a model call? Lookup questions ask where existing code is, such as "Where is the assemble function?". The model guesses their options. Preflight can look up real candidates in the workspace instead.

## Decision

1. **One agent, no tools.** The deep reviewer writes both the feedback and the questions. A separate question-writer agent would need a second model call per round and a new contract. We try it only if an evaluation shows better questions than today's (88% useful in #62).
2. **Questions keep coming through the `questions` field of the JSON reply.** That field is the tool's contract, and `parseDeepReview` is its validator. Whether #16 needs a real tool call instead, such as an `ask_user` MCP tool, is asked on [#16](https://github.com/Diekgbbtt/Preflight/issues/16#issuecomment-7240246408).
3. **Grounded options in the validation layer.** For a lookup question, Preflight replaces the model's options with up to 3 candidate paths:
   - from the file list (names only, no code content, so no consent needed);
   - from a definition search through the code tools, which apply the privacy policy: all files when `includeCode` is `workspace`, only the referenced files when it is `prompt-files` (the default), none when it is `off`.

   Other questions keep the model's options.
4. **The better fix is not to ask.** Most lookup questions disappear when the context already contains the answer. With `CLAUDE.md` loaded (#48), all "where is the corpus" questions disappeared (#62). Grounded options are the fallback for the rest.

## Evaluation

Script: [`scripts/eval-grounded-options.ts`](../../scripts/eval-grounded-options.ts). No model calls. Data: [`docs/measurements/grounded-options-2026-11-24/`](../measurements/grounded-options-2026-11-24/).

**Input.** The 74 `deep-v2` questions of the #18 clean re-run (`code-access-2026-11-24-deep-v2/runs.json`), at commit `d4dc55f`.

**Lookup rule** (`isLookupQuestion`). A question counts when:

- it asks where existing code is ("where is …", "which file …", "which part of the code …");
- it does not start with "where should" (a design decision);
- it does not ask where the user sees something ("appear", "show");
- it is not a compound question (contains "and"), because grounded options would drop its second part.

7 of 74 questions match, covering 3 distinct questions: the corpus (5 times), `assemble`, and the deep review.

**Grounding** (`rankCandidates`). Up to 3 paths, in this order:

1. files that define an identifier from the question (`git grep` for `function|const|class|interface|type|let <term>`);
2. files whose name is a term;
3. files whose name contains a term (source before tests before other files, shorter paths first).

**Labels.**

- **`better(1/2/same)`:** one domain expert compared the original and the grounded option set for each question. The sides were shuffled, and the key was not opened.
- **`right_in_1` / `right_in_2`:** Claude checked whether each set contains the correct location at `d4dc55f`:
  - corpus: `core/test/corpus.jsonl`;
  - `assemble`: `core/src/context.ts`;
  - deep review: `core/src/review.ts`, `extension/src/panel.ts` or `core/src/claudeCli.ts`.

### Results

| | Rows | Grounded better | Original better | Same |
|---|---|---|---|---|
| Original had options | 3 | 2 | 1 | 0 |
| Original had no options | 4 | 4 | 0 | 0 |
| **Total** | **7** | **6** | **1** | **0** |

| Correct location in the set | Grounded | Original |
|---|---|---|
| Rows | **7 / 7** | 1 / 7 |

- **The grounded candidates are correct.** In every row, the grounded set contains the right location. The original options did so once.
- **Grounding also corrects wrong options.** For `assemble`, the original option was `core/src/index.ts`, which only re-exports it; the grounded option was `core/src/context.ts`, where it is defined.
- **The informative comparison is small.** 4 of the 6 wins are against a question with no options at all. Against real original options, the grounded set won 2 to 1. In the one loss (the corpus question), the grounded list led with the right file, but its other two candidates were not corpus files (`corpus.test.ts`, `review-corpus.jsonl`).

### Limits

- **Tiny sample:** 7 pairs, 3 distinct questions, 5 of them the same corpus question.
- **Weak blinding:** grounded options are bare file paths and original options are prose or empty, so the two sides are easy to tell apart.
- **Simple rule:** keyword matching, not semantic understanding. Distractors such as test files fill slots when only one real candidate exists.
- **Offline only:** the grounded options were not shown to a model or used in a real round.

## What to build

Built in #73; live check in [`docs/measurements/live-check-16-2026-11-28/`](../measurements/live-check-16-2026-11-28/) (on that branch).

In a separate PR on top of the questions core (#64, #65):

- **`groundOptions(question, files, definitions)`** in core: pure. It returns up to 3 paths, or none when `isLookupQuestion` rejects the question.
- **`deepFeedback`** calls it after `parseDeepReview` and before the `Question` records are stored. The extension supplies the file list and the definitions through a new optional dependency, like the instruction loader.
- **A lookup question with candidates** stores them as its options and gets `optionsFrom: "workspace"`, an additive field in C4. The panel can then say where the options come from.
- **The user's free-text answer** stays possible.
- **No new model calls**, no tool loop.
- **Before it is on by default:** a short live check with a few real rounds.
