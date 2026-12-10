# 04 - Deep review adopts the layered checklist

**What to build:** the on-request deep review uses the same detail checklists as its checklist while never scoring.
Its targeting chain: take the latest fresh quick score, find the lowest top normalized by weight, find the most impactful missing detail inside it, skip details the recorded answers or instruction documents settle, then coach on the first unsettled detail.
It queries about system or task context, or success criterions, only when that part is completely missing; it focuses on changeReq sub-attributes in turn; it discriminates irrelevant details and never questions them.
Its issues carry draft facts, its assumptions carry interpretations, its suggestions carry recommendations (D1); it prioritizes by impact from the data-structures and algorithms level (D2); it checks settled ground first (D3); it counts evidence only when the material states it (D4).
It copies relevant instruction-document data into suggestions and questions.
The deep prompt version bumps.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] The deep system prompt contains the checklist adoption, the targeting chain and the scope rules.
- [ ] The deep request carries the latest fresh quick score when one exists and degrades gracefully without one.
- [ ] The reply schema keeps issues, questions, assumptions and the ready flag.
- [ ] The deep prompt pins to its new version hash.
