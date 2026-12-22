# 06 - Ambiguous-noun lexicon for the quick notes

**What to build:** the free, instant rule-tier notes replace the hand-picked vague-word matching with an exhaustive list of independently ambiguous nouns and contiguous ambiguous word chunks, derived by translating the collected concrete attribute nouns to their ambiguous counterparts and by the ambiguous-prompt literature.
The rule tier keeps its no-model-call contract and aligns its score and notes to the layered rubric (spec amendment and ADR 0005).
A draft whose ambiguity is expressed with a synonym of the old list words now earns the note; a precise draft containing one of the old words no longer earns it without an ambiguous reading.

**Blocked by:** None - can start immediately (the lexicon content arrives from the attribute collection).

**Status:** ready-for-agent

- [ ] The lexicon lives in one module beside the existing word lists.
- [ ] The notes corpus contains prompts that should clarify and prompts that should pass under the new lexicon.
- [ ] No model call is added to the rule tier.
