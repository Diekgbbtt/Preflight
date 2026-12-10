# Domain ontology v2: the hierarchical three-axis model (v3h)

Status: drafted from the owner's redistribution specification, before the v3h measurement.

## Layer model

| Layer | Entities | Role |
|---|---|---|
| Top (displayed, gated) | context, changeReq, successCriterions | The three scores the interface shows; the gate consumes their sum |
| Middle (scored) | systemContext, taskContext, functional, nonFunctional, target, consequents, proof(detail) | Each scored 0-20 by counting its leaf enums; tops are banded over the subtree's leaves |
| Leaf (verified) | the countable attribute kinds from the v2 anchors, redistributed | Presence checks; the expressions of each enum are what the middle score counts |

## Leaf redistribution map (v2 axis to v3h home)

| v2 material | v3h home | Leaf wording |
|---|---|---|
| context: affected area | systemContext | the affected area |
| context: source of truth | systemContext | ticket, design document or benchmark |
| context: workflow position | systemContext | where the task sits in the workflow |
| context: what the area does today / builds on | taskContext | current behaviour or existing parts the task builds on |
| scope: codebase constraint (what must keep working / must not change) | taskContext | contextual invariant (existing behaviour, flow or record pinned unchanged) |
| changeReq: capability | functional | the capability |
| changeReq: beneficiary or when it applies | functional | who benefits or when it applies |
| changeReq: input-output contract | functional | what goes in, what comes out, what must hold |
| target: surface | target | the surface |
| target: integration point / new-code bound | target | integration point the material shows, or explicit new-code bound |
| scope: decision settled or explicitly delegated | consequents | footprint decision settled or delegated |
| scope: pipeline step (order of work) | consequents | work order |
| scope: named cross-component effect (the blast-radius concern) | consequents | named upstream or downstream component and its effect |
| successCriterions: all three countables | proof detail | named test or check command; outcome-phrased statement; conditional behaviour or boundary with result |

## Banding rules

Middle entities: each 0-20 by counting its own leaves, mirroring the v2 bands per entity (documented in the rubric text).

Top entities: banded over the union of leaves in the subtree.

- context: 0 none; 5 product name only; 10 one leaf; 15 two; 20 three or more.
- changeReq: grounds = functional requirement with contract or beneficiary; target grounding (surface named for the change with what changes there); footprint closure (a settled or delegated decision, a named consequence, or a work order). 0 none; 5 wish only; 10 one ground; 15 two; 20 all three with no guess left.
- successCriterions: unchanged v2 bands.

Cap rule: a name confirmed by no material caps the target middle at 15, and only it. The cap no longer suppresses a top-level axis; it suppresses one middle inside changeReq.

Vacuous rule (inherited): a kind counts as addressed when the draft states it or the draft's own closures make the instance plainly absent.

## Gate mapping

Total = context + changeReq + successCriterions (0-60). Gates scale proportionally from v2's 80/55 on 100: clear at 48 or more, needs-work at 33 or more.

## Truth derivation and continuity

Per-case top truths derived by counting leaves under the rules above.

Result: context truths equal the v2 context truths for all 11 cases; proof truths are unchanged; changeReq truths change for exactly three mid cases (gaps-fold, rules-benchmark, fewshot-rewrite: 15 to 20) because their settled decisions and target grounding now count inside changeReq's footprint-closure and target grounds.

Level shifts caused by the redistribution, documented rather than hidden: gaps-fold, rules-benchmark and fewshot-rewrite move needs-work to clear at the proportional gate; guessed-file moves vague to needs-work. The redistribution raises the measured quality of the mid band; this is a structural consequence of the design, reported as such.

## Open ontology risks

1. The changeReq ground list mixes three grid types (functional completeness, extensional grounding, decision status); if the grader treats grounds as interchangeable, the 20 band may be reachable by surface naming alone - the halo risk in a new costume.
2. The invariant split (forbidden pins in context, settled or delegated decisions in changeReq) divides the old three-valued decision grid across two tops; a draft that pins AND delegates must feed both.
3. Axis independence is again untested; context and changeReq now share invariant material by design, so covariance is expected at the leaf level and must be watched at the top level.
