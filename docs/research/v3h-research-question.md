# Research question v2: the hierarchical three-axis model (v3h)

## Trigger

The trajectory experiment and the root-cause attribution located the rubric's binding flaw in the scope axis: -45 of the -130 final-state deficit (35%), the stagnation centre, and the site of a twice-replicated delegation penalty, while the literature offers no precedent for a scope dimension (REC-A4, REC-A3, REC-A8).

The owner's design response: dissolve scope and demote target, producing a hierarchical model.

## The v3h model (owner-specified)

- Top layer (displayed and gated): context, changeReq, successCriterions.
- Middle layer (where scoring happens; leaf enums are checked):
  - context = systemContext + taskContext; taskContext may carry contextual invariants (existing behaviour, flow or record pinned as unchanged or stated must keep working).
  - changeReq = functional description (expected behaviour, input-output data contract, primitive, capabilities) + nonFunctional description (when present) + target + the change's up/downstream consequent changes, where already-taken or delegated technical decisions live.
- Leaf layer: the current countable verification enums, redistributed under their parents.
- The interface displays only the three top scores.

## Primary research question

Does the hierarchical three-axis model (v3h), measured with the same cases, protocol and truth-discipline as the shipped flat five-axis rubric (v2), produce per-axis correctness ratios and a failure-mode profile that are structurally more accurate to the truth?

## Subquestions

| ID | Subquestion | Claim at stake |
|---|---|---|
| Q1 | Do the three top axes reach correctness ratios at least equal to v2's comparable axes on the same pools? | "consistently more accurate to the truth, structurally" |
| Q2 | Does the delegation penalty disappear when decisions move inside changeReq's footprint-closure ground? | The v3h motivation |
| Q3 | Does stagnation shift away from a dedicated scope axis, and does the trajectory failure-mode profile improve (inversion, integrity, saturation)? | Structural accuracy |
| Q4 | What truth revisions does the redistribution force, and are they rule-driven rather than convenience-driven? | Rule-first discipline |

## Method constraints (same as the prior pipeline)

- Cases: the same 11 validated drafts; trajectories converge verbatim onto the same validated strong texts.
- Protocol: 3 identical calls per state, per-axis medians, t0 gate on worst-run match.
- Truth: top-level v3h truths derived rule-first from the redistribution rules; continuity checked per case; every deviation from the v2 truth documented with its rule.
- Falsification-first: the literature pass hunts evidence against hierarchical aggregation before support.
- KILL rule: if the corpus shows that middle-layer-then-aggregate scoring is pronouncedly refuted (aggregation destroys calibration per multiple independent sources with converging mechanism), stop and report.

## Comparison design

- Control: v2 flat five-axis rubric, measured 2026-12-09 (out-t0-base.json, out-base.json).
- Treatment: v3h hierarchical rubric, experiment-local prompt and parser, product code untouched.
- Isolation: the deep lane is unchanged (same captured questions and options, same integration texts), so the only manipulated variable is the grader's rubric structure.
- Primary metrics: per-axis correctness ratios at t0; trajectory failure-mode profile (inversion, stagnation, integrity, saturation, level drops); the delegation case pair as the sharpest single test.
