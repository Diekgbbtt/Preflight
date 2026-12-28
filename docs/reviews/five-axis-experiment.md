---
artifact: experiment-results
version: "1.0"
created: 2026-12-08
status: completed
---

# Experiment results: the five-axis rubric for feature-request prompts

Intermediary measurement artifacts: branch `feat/draft-map-shallow-heads` at commit `c8b0da0`, under `docs/measurements/five-axis-2026-12-07/`.

## Summary

| Attribute | Value |
|---|---|
| **Experiment ID** | five-axis-rubric-2026-12 |
| **Experiment name** | Re-anchoring Preflight's prompt-quality rubric for feature requests |
| **Status** | Completed (stopping rule met; two evidence-backed follow-ups defined) |
| **Duration** | 2026-12-07 to 2026-12-08 |
| **Traffic allocation** | Not applicable: deterministic evaluation of prompt states, not traffic-based A/B |
| **Sample size** | 11 case drafts, 10 grader states, 357 model calls (305 with recorded cost, 0.18 USD total) |
| **Runner** | Live Claude CLI, haiku, thinking effort medium; one sonnet comparison pass |
| **Owner** | Repository owner; loop executed by the evaluation agent |
| **Design docs** | This document (problem and solution hypotheses); docs/reviews/five-axis-eval.md (iteration detail) |
| **Product under test** | Preflight VS Code extension: quick lane (score) and deep lane (grilling) for coding-agent prompt drafts |

## The problem hypothesis

### The claim under test

We believed the v1 evaluation model (rubric v1, four dimensions target/action/scope/done, 0-25 each) systematically misjudges the population it serves.

The population is the new feature request: a draft asking the coding agent to build something that does not exist yet.

The claim has a structural half and a behavioral half.

Structural: the four-axis ontology is the wrong abstraction for feature requests.

Behavioral: the grader compresses well-specified drafts toward the middle, so the send gate and the grilling loop under-serve exactly the drafts that are ready.

### The structural defects (P1 to P7)

Each defect was stated with a quoted clause from the v1 artifact before the loop began.

| ID | Defect | Quoted anchor or clause | Failure mode |
|---|---|---|---|
| P1 | Exact-name reward hacking | "25 = the exact file, function or component" | The grader cannot verify a file that does not exist, so invented paths earn top marks |
| P2 | Scope construct misdesigned | "25 = one task, clear edges, and what must not change is stated" | Greenfield features have little to protect; breadth is punished; the real construct (pipeline, decision-making, codebase constraints) has no home |
| P3 | Missing axis | none | System and task context is unrepresented |
| P4 | Verb bias | "action (what)" anchors | Extension requirements phrased as outcomes read as vague verbs |
| P5 | Grader-side compression | "Full credit means no guess is needed" | Strong drafts score mid under both rubric versions |
| P6 | Proof construct too narrow | "25 = the expected behaviour or a test that proves it is done" | One named test outscores acceptance coverage; outcome-phrased criteria go uncounted |
| P7 | Deep-lane pathologies | "Most drafts need zero or one issue" | Silence prior, issue-question split, no loop exit signal, dead rubric tokens in a no-score contract |

P1 to P6 were predictions from a pre-registered adversarial review.

P7 was a design observation carried into this experiment.

### Sub-project decomposition

| ID | Sub-project | Question it answers |
|---|---|---|
| SP1 | Ontology redesign | Do five axes (context, changeReq, target, scope, successCriterions) cover the feature-request construct? |
| SP2 | Anchor calibration | Can each anchor be phrased so a grader applies it the same way a careful reader would? |
| SP3 | Evaluation harness | Can we evaluate on a real codebase (Preflight itself) with production-like settings instead of synthetic drafts? |
| SP4 | Grader prompt loop | Does progressive enhancement over the quick-lane prompt raise agreement with ground truth? |
| SP5 | Deep-lane alignment | Does a checklist prompt with question-over-issue and a ready flag produce grounded grilling with an exit signal? |
| SP6 | Measurement infrastructure | Is the ground truth explicit, attribute-level, and stable under rule revisions? |

## Hypothesis recap (solution hypotheses)

| ID | Hypothesis | Prediction | Result |
|---|---|---|---|
| H1 | The five-axis ontology captures feature-request quality better than the four-axis one | Strong bounded drafts stop being punished for breadth; context becomes measurable | Partially confirmed: direction reproduced, final proof needs the outcome-labeled set |
| H2 | Countable attribute anchors raise grader agreement more than descriptive bands | Per-axis match rates rise after the rewrite | Confirmed for context, changeReq, target; refuted for the scope and successCriterions top anchors |
| H3 | A clear example without file names removes the file-name halo | changeReq and target rates rise | Confirmed: changeReq 0.82 to 1.00 in one step (iter2) |
| H4 | Inline per-axis count traces teach the counting procedure | TSR rises | Refuted: iter5 fell to 9/11; reverted |
| H5 | Conditional absence clauses ("plainly no instance") fix the pipeline credit | scope rate rises and holds | Refuted: iter6 failed the 5-run stability check; reverted |
| H6 | The iter3 decision clause ("how the work proceeds, not what the feature does") overcorrected the construct | Restoring settled-or-delegated choices recovers truth alignment | Confirmed: iter7 meets the stopping rule; the scope rate itself did not move |
| H7 | A stronger grader model closes the residual | Sonnet beats haiku on scope and successCriterions | Refuted: sonnet reproduces 0.55 and 0.45 |
| H8 | deep-v4 produces grounded grilling and a usable exit signal | Questions cite design-doc facts; ready equals "no open decisions" | Confirmed qualitatively (see deep-lane observations) |

## Primary metric: grader fidelity (TSR)

Definition: for one case and one axis, a model score matches ground truth when the absolute difference is at most 5 points (one step).

A case passes when at least 3 of 5 axes match.

TSR is the fraction of passing cases.

Aggregation: worst run of 3 identical calls per case, so a case must pass on every completed run.

The framework names this Task Success Rate; in this experiment it measures grader fidelity against an attribute-level ground truth, not end-user task success.

| Variant | TSR | Cases | 95% CI (Wilson) | Aggregation |
|---|---|---|---|---|
| Control: v1 rubric, mapped to the new axes | 7/10 | 10 (one CLI error excluded) | 0.40 to 0.89 | single run |
| Treatment: v2 rubric, iter7 (shipped) | 11/11 | 11 | 0.74 to 1.00 | worst of 3 runs |

Interpretation: the direction favors the v2 rubric, and the treatment was judged under the harsher aggregation.

With 10 and 11 cases the confidence intervals overlap, so this difference is not statistically established.

The load-bearing evidence is structural (per-axis and segment results below), not the TSR delta alone.

Baseline note: the v1 model has no context axis, so its TSR uses the four mapped axes with a 3-of-4 pass rule.

The v1 failures concentrate on the two strongest drafts (catalog-strong: scope 10 vs truth 20; edit-strong: context 10 vs 20, changeReq 10 vs 20).

## Secondary metrics

### Per-axis match rates, shipped state (worst of 3 runs)

| Axis | Rate | 95% CI (Wilson) |
|---|---|---|
| context | 0.91 | 0.60 to 0.97 |
| changeReq | 1.00 | 0.74 to 1.00 |
| target | 1.00 | 0.74 to 1.00 |
| scope | 0.55 | 0.27 to 0.77 |
| successCriterions | 0.45 | 0.20 to 0.71 |

### Level agreement on the five strongest drafts (first run of the shipped state)

| Case | Model score | Ground truth | Model level | Truth level |
|---|---|---|---|---|
| catalog-strong | 60 | 90 | needs-work | clear |
| edit-strong | 75 | 95 | needs-work | clear |
| delegation-strong | 75 | 85 | needs-work | clear |
| answers-amend | 50 | 80 | vague | clear |
| gaps-fold | 40 | 75 | vague | needs-work |

The grader compresses strong drafts toward the middle.

This is the single most important number set for the send-gate decision.

### Variance

Identical runs move individual axes by one to two steps.

Example: edit-strong context scored 15, 15, then 10 within one iteration, and 10, 15, 20 across three runs of another.

catalog-mid totals ranged 30 to 60 across the ten states.

Worst-run matching absorbs this for the pass rule; it is too large for level-edge decisions.

## Guardrail metrics

| Guardrail | Result | Status |
|---|---|---|
| Product contract | 895 tests, typecheck and build green at every shipped state; parser rejects invalid dimensions; stale v1 scores invalidated by design through the rubric version | Pass |
| Deep-lane grilling quality | Unchanged since iter0; grounded, doc-citing questions on all 11 cases; ready is false exactly while open decisions remain | Pass (qualitative) |
| Cost and latency | 0.18 USD across 305 recorded calls; median 5.3 s, p90 10.3 s per call on haiku | Pass |
| Truth integrity | Rule-first revision discipline; two self-caught ground-truth errors corrected under the new rules before further iterations | Pass with disclosure (see limitations) |

## Segment analysis

### By draft strength (shipped state, worst-run matches)

| Segment | context | changeReq | target | scope | successCriterions |
|---|---|---|---|---|---|
| Weak (catalog-vague, edit-vague, guessed-file) | 3/3 | 3/3 | 3/3 | 3/3 | 2/3 |
| Mid (catalog-mid, answers-amend, gaps-fold, rules-benchmark, fewshot-rewrite) | 4/5 | 5/5 | 5/5 | 3/5 | 2/5 |
| Strong (catalog-strong, edit-strong, delegation-strong) | 3/3 | 3/3 | 3/3 | 0/3 | 1/3 |

Segment insight: the compression is concentrated entirely in the strong segment.

Weak and mid drafts grade close to the truth; the scope and successCriterions 20-anchors are where the grader stops following the rubric.

That is the segment the send gate most needs to clear correctly.

### By provenance

The two probes behave as designed: guessed-file caps target at 15 in every state (cap rule working), and delegation-strong confirms that explicit delegation is rewarded on scope in principle but not at the 20 anchor.

### By grader model

The sonnet pass reproduces the same residual (scope 0.55, successCriterions 0.45) with one run.

This converts "grader model too weak" from hypothesis to refuted, at indicative strength.

## The paths walked: pivots and stopping rationale

| State | Change | TSR | Axis rates (ctx/chg/tgt/scope/proof) | Decision and the fact that drove it |
|---|---|---|---|---|
| v1 baseline | reference run of the old system | n/a (mapped 7/10) | strong drafts 40-55 vs truth 85-95 | Problem confirmed grader-side, not only anchor-side |
| iter0 | v2 rubric as designed | 0.91 | 0.82/0.91/0.91/0.73/0.36 | edit-strong matched 1/5: systematic under-scoring begins the loop |
| iter1 | count-the-attributes anchor rewrite | 0.82 | 0.82/0.82/0.91/0.64/0.55 | Mixed: proof counting improved, changeReq regressed; kept the frame, searched for the missing high anchor |
| iter2 | added an outcome-first clear example without file names | 1.00 | 0.82/1.00/0.91/0.73/0.36 | Kept: single largest effect of the loop (changeReq 0.82 to 1.00) |
| iter3 | decidable attribute definitions | 1.00 | 0.91/1.00/1.00/0.55/0.45 | Kept: context and target reached ~1.00; truth recalibrated under the new rules (two of my own truth errors found) |
| iter4 | outcome-phrasing proof rule, pinned-behaviour scope rule | 1.00 | 0.82/1.00/1.00/0.64/0.45 | Kept: held the stopping rule; residual unchanged |
| iter5 | worked counting example with per-axis traces | 0.82 | 0.82/0.91/0.82/0.64/0.36 | REVERTED: regression under the framework's revert rule |
| iter6 | conditional pipeline and proof anchors | 0.91 | 0.82/0.91/0.91/0.73/0.45 | REVERTED: failed the 5-run stability check (edit-strong 1/5, proof 0.27) |
| sonnet check | iter4 prompt on sonnet | 1.00 | 0.91/1.00/1.00/0.55/0.45 | Evidence pivot: same residual on a second model; downgraded to indicative by the literature pass (cross-judge replication is weak evidence; see docs/reviews/five-axis-literature-grounding.md) |
| iter7 | full decision-making reading restored in scope (shipped) | 1.00 | 0.91/1.00/1.00/0.55/0.45 | SHIPPED: construct-correct clause, stopping rule met |

### Pivot narratives

Pivot 1 (iter0 to iter1): the diagnosis was that haiku judges holistically instead of counting.

The rewrite made anchors countable.

The result was mixed (TSR fell one case, proof counting rose), so the frame was kept and the search continued rather than reverting a non-improving-but-informative change.

Pivot 2 (iter1 to iter2): an examples audit showed the only Clear example required exact file names, so every file-less strong draft had no high anchor to imitate.

One added example produced the largest single improvement of the loop.

Pivot 3 (iter2 to iter3): per-axis tables located the residual in three undecidable spots (what counts as current behaviour, what counts as a scope kind, what counts as proof).

Rewriting those as countable definitions fixed context and target.

During this step the ground truth itself was recalibrated under the new rules, which exposed two of my own truth errors.

Pivot 4 (iter3 to iter4): the proof axis needed a phrasing rule (outcomes count, instructions do not) and the scope axis needed a pinned-behaviour rule for its 20.

The stopping rule held.

Pivot 5 (iter4 to iter5): teaching the counting with inline traces regressed the grader.

Reverted on the framework's revert rule.

This refutes the assumption that chain-of-thought traces in the system prompt help a small grader on a counting task.

Pivot 6 (iter5 to iter6): conditional absence clauses failed a 5-run stability check.

Reverted.

Pivot 7 (evidence): the sonnet pass reproduced the residual exactly, so further model upgrades are not the lever.

Post-hoc correction from the literature pass: a preregistered cross-provider study (REC-E7 in docs/research/five-axis-literature-corpus.md) found that swapping judges can change rankings, so the sonnet reproduction indicates robustness at haiku class but does not settle rubric-boundness.

Pivot 8 (iter6 to iter7): construct analysis showed that my own iter3 qualifier had narrowed "decision-making" to work-process decisions, contradicting the construct the truth scores.

Restoring the full reading produced the shipped state.

### Stopping rationale

The stopping rule (at least 3 of 5 axis matches for every case) was met from iter2 onward and held in iter3, iter4, and iter7.

Two further attempts to raise the axis bar (traces, conditional clauses) failed with evidence and were reverted.

The sonnet check removed the model upgrade from the option space at haiku class; the literature pass set the boundary of that inference.

The remaining lever is a different measurement activity (outcome-labeled arbitration of the two 20-anchors, ticket #33), not another prompt edit.

Under progressive enhancement, the loop stops when no further improvement is found; that condition is met and documented.

## What the end result solves, and the measurement that backs it

| Property | Problem it solves | Backing measurement |
|---|---|---|
| Unverifiable-name immunity (cap rule) | P1 | guessed-file scores target 15 (capped) in all ten states; v1 had no cap; the deep lane asks where the named file should live instead of confirming it |
| Boundaries over breadth (scope construct) | P2 | catalog-strong (two features, fully bounded) scored 50 vague under v1 and 55 to 80 under v2 states; v2 never applies the whole-project punishment |
| A context axis exists | P3 | context match rate 0.91 final; the v1 mapped baseline has no context column by construction |
| Outcome-phrased requirements (changeReq) | P4 | changeReq match rate 1.00; the weak-to-strong gradient is preserved (edit-vague 5 to 10 vs edit-strong 15 to 20 across states) |
| Decidable proof construct | P6 | named tests and check commands count (edit-strong successCriterions 20/20/20 in iter4 runs); partial: outcome-only drafts still under-score |
| Grounded grilling with an exit signal | P7 | deep-v4 asks 2 to 3 doc-grounded questions per case, sets ready false exactly while open decisions remain; qualitative pass on all 11 cases |
| Reduced grader-side compression | P5 | edit-strong moved from 40 (v1) to 70 to 85 (v2 states) against truth 95; residual documented, not solved |

## Learnings

### What we learned

1. Examples dominate anchor wording.

One added example moved an axis from 0.82 to 1.00 while four wording rewrites moved others by fractions.

2. Decidable beats descriptive.

Anchors phrased as countable attributes with explicit inclusion rules raised two axes to ~1.00.

3. The metric choice gates the conclusion.

The 3-of-5 pass rule with a ±5 tolerance passes at a 0.45 worst-axis rate; per-axis rates must be reported alongside TSR or the result flatters itself.

4. Two independent models failing the same anchors the same way is evidence of under-determination, not noise.

5. Chain-of-thought traces in a small grader's system prompt can hurt a counting task (iter5).

### Surprising findings

- The compression is segment-localized: weak and mid drafts grade well; only strong drafts compress.

- My own ground truth contained two errors that the rule revisions exposed; ground truth is a living artifact, not a fixture.

- Stale documentation is part of the evaluation surface: ARCHITECTURE.md's persistence statements shaped the deep lane's strongest questions, and docs/USAGE.md was cut by the context budget in every deep run.

### What we still don't know

- Whether the two 20-anchors or my truth readings are the correct calibration; arbitration needs agent outcome labels.

- Whether the residual generalizes beyond Preflight-domain drafts.

- Whether the variance is prompt-stabilizable or inherent to the grader class.

## Limitations

This section applies an adversarial standard to the experiment itself.

1. Ground-truth circularity.

I authored the rubric, the cases, and the ground truth.

The rule-first discipline (rules changed, then truth re-derived) reduces but does not remove the circularity, because the same person operationalizes both sides.

An independent adjudicator re-scoring the 11 drafts would break the loop.

2. Truth non-stationarity.

The ground truth was revised at iter3 under the new rules.

Rates from iter0 to iter2 were computed against the earlier truth; cross-iteration rate comparisons are confounded at that boundary.

The TSR pass rule is robust to the shifts, the axis rates are not exactly comparable.

3. Benchmark contamination.

The draft "Add a task catalog to the panel." appears verbatim as the Vague example in both system prompts.

Its scores are anchored by the in-prompt example and are not independent evidence.

The examples were otherwise drawn from a disjoint domain, but the next round should regenerate examples from a corpus disjoint from the case set.

4. Sample size and power.

Eleven cases give wide intervals (a 0.91 rate carries a 0.60 to 0.97 CI).

The experiment cannot certify the 90 percent quality gate for any axis.

The TSR difference versus the mapped v1 baseline is directionally positive and not statistically established.

5. Population and selection.

All cases are Preflight-domain drafts authored from the repository's own issue bank.

There is no sampling frame of real user drafts, and grillable feature requests are over-represented by construction.

6. Variance and aggregation.

Three runs per case with worst-run matching is a coarse variance control; one 5-run check exists, for one state only.

Level-edge verdicts are unstable (catalog-mid totals span 30 to 60 across states).

7. Emulation gaps.

The harness covers the instruction and design-doc loader, the prompt-files source, and file-name notes.

It omits the session slice, the git diff, diagnostics, and LSP symbols.

The manifest reports these honestly, and the drafts under test do not reference them, but production behavior may differ.

8. Documentation drift as confounder.

The deep lane's best questions rely on ARCHITECTURE.md facts that the repository itself may have outgrown; the evaluation inherits documentation staleness.

9. Single point in time.

One date, one machine, one CLI version (2.1.337); provider drift is unmeasured.

The sonnet comparison is a single run and is indicative, not powered.

## Research directions

| ID | Hypothesis | Test design |
|---|---|---|
| R1 | Emitting a short per-axis rationale improves calibration (self-consistency) and unlocks the attribute-accuracy proxy metric | A/B the same 11 cases with and without the rationale field; compare TSR, axis rates, and cost |
| R2 | Median-of-N aggregation cuts variance below one step | Post-hoc median over the collected run sets, then one 5-run confirmation; compare worst-run and median TSR |
| R3 | Agent outcome labels arbitrate the two 20-anchors | Score 30+ drafts, send each to a real agent, label succeeded-first-send / needed-clarification / failed; fit thresholds and re-anchor scope 20 and proof 20 against outcomes (ticket #33) |
| R4 | A separate verifier call (score, then re-count attributes against the draft) reduces compression | Contrast with the failed in-system traces; same cases, cost-tracked |
| R5 | Making the deep lane emit per-axis open-attribute lists turns deep quality into a measurable set-overlap metric | Schema addition + the same ground truth's open-attribute lists |
| R6 | Re-anchoring the rule tier to the five axes raises tier-1 and quick-lane agreement | Ticket #90: rules benchmark extended with the five-axis case set |
| R7 | Example-corpus hygiene removes the contamination effect | Regenerate examples from a corpus disjoint from the case set; measure catalog-vague score drift |
| R8 | The residual is rubric-bound, not model-bound, at scale | Run the same truth on 3 models x 3 runs x 11+ cases; test the model-term interaction |

## Recommendation

### Decision: ship

The v2 rubric and deep-v4 prompt ship on branch `eval/five-axis-rubric`.

Rationale: the structural defects P1 to P4 and P7 are solved or measurably improved; the stopping rule is met; the residual (P5, P6 at the 20-anchors) is documented with a measurement path, and further prompt edits without new evidence are refuted by the sonnet result and the literature pass.

Honesty requirement for the rollout message: TSR here means grader fidelity against an attribute-level ground truth, and the primary delta over v1 is not statistically powered at n=10/11.

The per-axis and segment tables carry the case.

### If shipping

- Merge the branch, or re-apply the worktree state to a fresh branch (the worktree's git link was pruned externally; the files are intact).
- Surface the deep lane's `ready` field in the deep view (contract exists, view pending).
- Keep the harness runnable: scripts/eval-five-axis.ts with the cases and truth files.
- Capture production score telemetry to build the outcome-labeled set for R3.

### If iterating (recommended next experiment)

- R1 plus R3: rationale field and outcome-labeled arbitration.
- Timeline: after the branch lands; the harness needs one schema field and one labeling session.

## Next steps

| Action | Owner | Due |
|---|---|---|
| Land the branch or re-apply its state | Repository owner | this week |
| Surface `ready` in the deep view | Panel owner | next panel ticket |
| Regenerate prompt examples from a disjoint corpus | Evaluation agent | before the next rubric change |
| R1 rationale A/B | Evaluation agent | with the next iteration |
| R3 outcome labeling session | Repository owner + agent | ticket #33 |

## Appendix

### Raw data

- Cases: scripts/five-axis-cases.jsonl
- Ground truth: scripts/five-axis-truth.json (attribute-level rationale per case and axis)
- Results: docs/measurements/five-axis-2026-12-07/out-iter0.json through out-iter7.json, out-iter6-stability.json, out-sonnet-check.json
- Iteration detail: docs/reviews/five-axis-eval.md
- Harness: scripts/eval-five-axis.ts

### Statistical methodology

- Estimator: proportion of cases passing (TSR) and proportion of axes matching (per-axis rates), tolerance ±5, worst-run aggregation over k identical calls.
- Intervals: Wilson 95 percent score intervals, stated per rate.
- No hypothesis tests are applied; n=11 cannot support them at useful power.
- Aggregation asymmetry: the treatment is judged worst-of-3, the control single-run; this biases against the treatment, which strengthens the directional claim.
- The v1 mapped TSR uses a 3-of-4 rule because the context axis has no v1 counterpart.

### Known issues

- The ground-truth revision at iter3 breaks strict cross-iteration comparability of axis rates.
- One case (catalog-vague) is verbatim-anchored by an in-prompt example.
- One v1 baseline call failed with a CLI error and is excluded.
- The deep runs cut docs/USAGE.md on the context budget in every case, so the deep lane's design-doc coverage was partial by budget, not by choice.
- The working state lives in an opencode worktree whose git link was pruned externally on 2026-12-08; the files are intact and the branch history is not currently reachable from the main repository.
- A literature grounding pass on 2026-12-08 revised three claims: the compression attribution (the documented judge-bias direction is opposite; our residual is best read as anchor-truth under-determination), the sonnet-check inference (downgraded to indicative), and the gate's unmeasured predictive validity (LLM-judge scores track execution outcomes poorly; R3 is now mandatory). See docs/reviews/five-axis-literature-grounding.md and docs/research/five-axis-literature-corpus.md.

*Results documented on 2026-12-08.*
