# 05 - Rewriter ablation and template

**What to build:** the separate rewrite action improves the prompt with one single responsibility: improve from the clarifications gathered so far plus the model's prompt-engineering knowledge.
The [placeholder] mechanism is removed completely: the rewrite never asks for details and never invents an unknown; an unknown the answers and the documents do not supply is omitted.
The output renders light labeled sections aligned to the top-level entities: Context:, Change:, Success criterions:.
The rewrite request carries the concepts C1 (explicit task, context, constraints, success criterions), C2 (preserve intent, change structure only), C3 (explicit constraints and invariants), C4 (few strong statements).
Relevant instruction-document data is copied into the fitting sections.
The rewrite examples are regenerated without placeholders and label-balanced; the rewrite prompt version bumps.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] The rewrite request contains the four concepts and the omit-never-invent rule.
- [ ] No rewrite example contains a placeholder, and the sections match the top-level entities.
- [ ] The rewrite prompt pins to its new version hash.
- [ ] The panel applies the rewrite as today.
