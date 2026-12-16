# Solution limitations: diminishing design concepts

Status: adjudicated 2026-12-16.
Method: adversarial-deliberation (critic-defender-judge mode) with a requirements-engineering domain-expert critic, per the falsification-first audit results.
Purpose: paper-ready limitation entries for the final paper's limitations section.
Each full sentence stands on its own line.

## Adjudication record

Append-only decisions. Earlier events are never edited.

| # | Date | Decision | Reason |
|---|---|---|---|
| D1 | 2026-12-16 | Tactic selection: adversarial-deliberation, critic-defender-judge; critic perspective: senior requirements-engineering researcher, with empirical-SE measurement and agentic-benchmark auxiliary lenses | The user requested an adversarial review from a domain expert to profile the two diminishing design concepts as limitations |
| D2 | 2026-12-16 | L1 verdict: ACCEPT as a limitation, with two wording conditions | Three attacks carried converging evidence; the outcome-versus-fidelity fence must be stated |
| D3 | 2026-12-16 | L2 verdict: ACCEPT as a limitation, with two wording conditions | The measured costs are real; the causal attribution stays associative until an ablation isolates the enum contribution |
| D4 | 2026-12-16 | Noise classification gate registered (below): the single-run wobble is an unclassified observation with three competing explanations | The owner's claim: the noise may not be a defect, or may be ablated at the counting and identification layer; the gate decides before any remedy is built |
| D5 | 2026-12-16 | CR-9 registered as a conditional change requirement: counting and identification enhancement | Triggered only by the gate; attacks the source of the variance |
| D6 | 2026-12-16 | CR-10 registered as a conditional change requirement: median-of-N aggregation plus agreement statistics | Triggered only by the gate; absorbs residual variance; runs after CR-9 if both trigger |

## L1: Breadth is not penalised by the specification score

Design concept as shipped.
The rubric retired scope as a scored top axis.
Scope dissolved into task-context invariants and footprint consequences.
Enumeration earns credit: every named place, obligation and consequence adds a countable leaf.
No top or band prices how many asks one draft bundles.
The only counter-force is advisory: rule-tier broad-scope and multi-task notes, and a one-task question.
These notes do not alter the score, and the send gate is off by default.

Why the literature diminishes it.
GameLogicBench shows that all twelve evaluated models solve fewer tasks as task scope expands, from isolated mechanics to repository-scale features (REC-A7).
The requirements tradition bounds items by atomicity, not by a positive scope construct (REC-A8).
Our design dropped the atomicity constraint together with the scope construct.
Explicit behavioural obligations carry most of the measured benefit, but they do not redeem bundling (REC-A10).

Measured local counterpart.
A multi-ask draft can outscore the atomic draft of one of its asks.
Each enumerated ask adds leaves across functional, target, consequents and proof.
The changeReq top carries a 50 percent weight, so bundling scales the total.
The rule tier's scope notes fire on lexicon words with a known false-positive history, so its protection is noisy and ignorable.
No trajectory in our suites measured an atomicity effect.

Attack record (domain-expert critic).

| ID | Attack | Severity | Evidence |
|---|---|---|---|
| A1 | Score-optimal and outcome-optimal prompts diverge: the instrument's optimum rewards bundling while agent success declines monotonically with scope | HIGH | REC-A7; audit verdict F-b BROKEN strong form |
| A2 | Construct invalidity for outcome-facing readings: the score rises with every enumerated ask, so a bundled draft can beat the atomic draft that the literature favours | HIGH | REC-A7; derivation over the leaf enum in core/src/rubric.ts |
| A3 | The mitigation channel is advisory and noisy, so the protection does not bind | MEDIUM | Rules benchmark 46.9 percent false positives; variant summary |
| A4 | Against the strongest defence: absence of a rubric-level scope construct is not evidence of validity for dropping the constraint; REC-A8 describes atomicity as a constraint, and the grounding pass itself recorded the scope axis as the weak flank | MEDIUM | REC-A8; grounding pass cluster A |
| A5 | User practice contradicts the design: participants split work into small chunks and check each | LOW | Interview theme "Task-specific scope and prompt structure" (P3, P4) |

Strongest attack: A2.

Defence record.

| ID | Defence | Disposition |
|---|---|---|
| E1 | The shipped claim is fidelity to attribute truth, not outcome prediction; the validity envelope forbids outcome claims until R3 runs | Adjudicated: correct, and it defines the fence |
| E2 | Atomicity enforcement sits where it is cheap: the free rule tier flags bundling instantly, and a model-tier penalty would add a contested construct to the highest-weighted top | Adjudicated: partially valid; the notes channel does not bind |
| E3 | Footprint closure rewards delegation, which is the requirements-correct way to bound a draft without enumerating everything | Dissent preserved: plausible and unmeasured |

Reframe test.
The weakness "the rubric rewards bundling" was tested for reframing as "the rubric rewards explicit enumeration, and the rule tier flags bundling".
The reframe holds only for the notes channel.
It fails for the gate, because the notes do not alter the score.
Residual weakness stands.

Assumption register.

| ID | Assumption | Status | Evidence strength | Criticality |
|---|---|---|---|---|
| AS1 | Score-optimal prompts coincide with outcome-optimal prompts | Implicit, load-bearing | Contradicted by REC-A7 | Critical |
| AS2 | Advisory enforcement suffices without scoring | Explicit, load-bearing | Untested ablation | High |
| AS3 | Delegation substitutes for atomicity | Implicit, decorative | Plausible per REC-A2, unmeasured | Low |
| AS4 | The score is a fidelity instrument | Explicit, load-bearing | Supported by the validity envelope | Defining |

Conclusion sensitivity.
Perturbing AS1 flips the limitation from boundary note to direct validity threat, so AS1 is the critical assumption.
Perturbing AS2 does not change the verdict either way, so the limitation is robust to the mitigation question.
Interaction AS1 with AS4: the limitation is a boundary note exactly and only while fidelity framing holds.
Overall robustness of the limitation statement: robust.

Verdict.
ACCEPT as a limitation.
Condition 1: word it against outcome-facing claims; fidelity claims keep the validity envelope fence.
Condition 2: state that the delegation counter-argument exists and is unmeasured.
Confidence that the concept is outcome-safe: 0.40 before the audit, 0.10 after A1 and A2, updated on converging independent evidence.
Unresolved dissent: E3 remains open at 0.25 until a delegation-versus-atomicity measurement exists.

## L2: Enum granularity is paid in run-to-run stability, not in median accuracy

Design concept as shipped.
The layered rubric judges 40 leaf attribute kinds where its research predecessor judged about 15.
Leaves are judged for presence with synonym lists, then banded, then cross-checked against their count-derived bands.

Why the literature diminishes it.
Higher rubric complexity and conservative aggregation decreased human-autorater agreement (REC-H3).
Judge accuracy collapses as taxonomy granularity rises, from 0.66 at four classes to 0.42 at 27 classes (REC-H6).
A richer rubric does not automatically yield better evaluation, and judges collapse nominal dimensions (REC-H2).
No evidence shows decomposition helping over a fair direct-prediction baseline (REC-H4).
Checklist benefits are inconsistent for direct scoring, and fine-grained variants degrade on hard examples (REC-H7, REC-H10).

Measured local counterpart.
Median accuracy held at the gate: 1.00 on context, 1.00 on changeReq, 0.87 on successCriterions, with a cross-check reject rate of 0.015 in the ship zone.
The costs are measured where the enum is finest: per-run axis spread widened from 1.3 to 3.4, context over-counts one step on 7 of 15 cases, and the proof top lost 0.13 correctness on mid drafts.
Single-run users see the wobble that the three-run harness medians absorb; two short imperative drafts collapsed bimodally (totals 44, 0, 13 and 0, 44, 0).

Attack record (domain-expert critic).

| ID | Attack | Severity | Evidence |
|---|---|---|---|
| B1 | The registered complexity-agreement risk materialised: wider wobble, generous over-counting and two localised proof losses | HIGH | Cascade results; REC-H3 and REC-H6 predicted the direction |
| B2 | The granularity paradox is dose-dependent, and 40 kinds sits beyond the measured safe zone with no dose-response curve to claim safety | HIGH | REC-H6 |
| B3 | Against the strongest defence: ship-zone correctness is a median property; calling the cost "no accuracy cost" conflates the three-run harness protocol with the single-run product protocol | MEDIUM | Cascade results learning 5; the bimodal collapse cases |
| B4 | The contribution is confounded: the enum extension shipped together with prompt rewrites and example changes, so no ablation isolates granularity | MEDIUM | Cascade spec decisions |
| B5 | Label emission created a new echo-fidelity surface, with directional in-context bias documented for examples | LOW | core/src/schema.ts splitLabels; REC-B8 |

Strongest attack: B1.

Defence record.

| ID | Defence | Disposition |
|---|---|---|
| E4 | Median accuracy held on all 15 cases within tolerance, and the pre-registered falsification gate passed | Adjudicated: correct, and it anchors condition 1 |
| E5 | The extension bought the auditability metric: label-to-band drift within one step on at least 99 percent of runs, mean drift 0.23 to 1.48 | Adjudicated: correct; the counterweight the paper must present |
| E6 | The remaining misses are localised and known (footprint-closure under-detection, proof mid-drafts), not the diffuse degradation the paradox implies at 27 classes | Adjudicated: partially valid; dose-response is still unknown |

Reframe test.
The weakness "granularity is free" was tested for reframing as "granularity is paid in wobble, not in median accuracy".
The reframe is legitimate and adopted.
It is the wording of this limitation.

Assumption register.

| ID | Assumption | Status | Evidence strength | Criticality |
|---|---|---|---|---|
| AS5 | Judge capacity scales with enum size at this model class | Implicit, load-bearing | Contradicted at the margin by spread and over-counting | Critical |
| AS6 | Medians protect the gate | Explicit, load-bearing | True in the harness; untested in the single-run product | High |
| AS7 | Synonym lists prevent lexical misses | Implicit, decorative | Supported partially; wording sensitivity cuts both ways (REC-A6) | Low to medium |

Conclusion sensitivity.
Perturbing AS5 toward a 20-kind enum predicts narrower spread per REC-H6, so AS5 is the critical assumption.
Perturbing AS6 to the single-run product reproduces the demonstrated edge instability, so AS6 is the second critical assumption.
Interaction AS5 with AS6: finer enums and single-run verdicts compound, which is the shape of the product risk.
Overall robustness of the limitation statement: robust.

Verdict.
ACCEPT as a limitation.
Condition 1: state that median accuracy held and the falsification gate passed, so the limitation is about stability, not correctness.
Condition 2: word the attribution as associative, because B4 removes the causal claim until an ablation exists.
Confidence that the extension was net-costly: 0.55 before the audit, 0.15 after B1 and B2 for the "free" form; the net-utility question stays open at 0.50 because E5 is real.
Unresolved dissent: E5 stands as the counterweight, and the paper should present auditability and stability as a trade.

## Provenance

| Claim | Corpus record | Local artefact |
|---|---|---|
| Monotone outcome decline with task scope | REC-A7 | docs/research/five-axis-literature-corpus.md |
| Atomicity as the RE constraint | REC-A8 | docs/research/five-axis-literature-corpus.md |
| Obligations dominate structure | REC-A10 | docs/research/five-axis-literature-corpus.md |
| Complexity lowers agreement | REC-H3, REC-H2, REC-H4 | docs/research/five-axis-literature-corpus.md addendum |
| Granularity paradox dose-response | REC-H6 | docs/research/five-axis-literature-corpus.md addendum |
| Checklist inconsistency for direct scoring | REC-H7, REC-H10 | docs/research/five-axis-literature-corpus.md addendum |
| Wider run-to-run spread, over-counting, proof losses | measured | docs/reviews/prompt-eval-cascade-results.md |
| Bimodal collapse on imperative one-liners | measured | docs/reviews/prompt-eval-cascade-results.md |
| Advisory-only scope notes and gate defaults | shipped | docs/USERS_REQUIREMENTS.md variant summary; extension/src/panel.ts |
| Cross-judge and scale cautions | REC-E7, REC-B12, REC-E9 | docs/research/five-axis-literature-corpus.md |

## Untested attack surface

No cross-model replication exists for either limitation, so both carry the REC-E7 caution.
No ablation isolates the enum contribution, so L2's attribution is associative.
No atomicity ablation exists, so L1's mitigation status is a candidate, not a finding.

## Conditional further change requirements: the L2 noise gate

The single-run noise behind L2 is an unclassified observation.
Three explanations compete, and they call for different remedies or none.

| Hypothesis | Meaning | Remedy |
|---|---|---|
| H-N1 Rubric defect | The counting and identification mechanism itself produces unstable labels and over-counts | CR-9 |
| H-N2 Protocol property | Single-run consumption of a noisy judge is the defect; the judge is acceptably stable under aggregation | CR-10 |
| H-N3 Fixture artefact | The measured events are fixture-design defects (the clause-fragment class already documented), not rubric defects | None; the carried fixture fix |

The gate decides among them before any remedy is built, per decision D4.

### The gate (pre-registration draft)

Timing: after the currently listed change requirements (CR-1 to CR-8) are implemented.
Instrument: a factual-ground-truth quality suite; per-top truth bands authored factually, extending the existing truth files (scripts/five-axis-truth.json, scripts/grader-pathology-v3h-truth.json) to the current enum, with one factual ground truth per case.
Protocol: 3 identical single-run quick calls per case, no medians in the product path, so the measurement observes the product protocol as users see it.
Metrics and candidate trigger thresholds (to be pre-registered in the measurement plan before the run):

| Metric | Definition | Trigger threshold (draft) |
|---|---|---|
| Single-run accuracy | Per-top correct-within-plus-or-minus-5 rate against factual ground truth, single runs | Any top below 0.90 triggers CR-9 |
| Verdict stability | Share of cases whose level (clear, needs-work, vague) flips across the 3 identical runs, watched at the 80 and 55 edges and the 65 gate threshold | Above 0.15 triggers CR-10 |
| Identification quality | Share of runs whose emitted labels survive span verification and whose context over-count persists | Over-count on more than one third of cases, or flags above 0.50, triggers CR-9 |
| Reject and flag rates | Cross-check reject and flag rates against the shipped 0.015 and 0.37 | Reject above 0.05 re-opens the ship gate; flags above 0.50 support CR-9 |

Dispositions: all metrics inside bounds record the noise as H-N3 or a protocol property and close the open question; accuracy triggers route to CR-9; stability-only triggers route to CR-10.
If both trigger, run CR-9 first, then re-measure before CR-10, so a 3x cost is never paid for variance already ablated at the source.

### CR-9: counting and identification enhancement (conditional)

Design concepts.
Span-anchored attribute labels: every emitted leaf label must carry the exact draft span that expresses it.
Coupled-leaf merging: resolve the nine-pair coupling watch-list left open by the cascade attribute collection.
Outcome-anchored band recalibration for the context union.

Research that backs it.
Traceable binary checklist items improve evaluator agreement by 0.45 (REC-B5), and per-item decidable criteria beat holistic reward models, with verifiable items executed programmatically (REC-A9).
Criteria couple behaviourally under LLM judging; merging coupled criteria is the recommended mitigation (REC-H5), and pruning or merging entangled traits is its own remedy (REC-H2).
The grounding pass independently recorded countable anchors as the winning design, which span anchoring strengthens rather than weakens.
The repo precedent exists in code: the issue parser already verifies that a quoted span occurs in the prompt before keeping it (parseIssues in core/src/schema.ts).

Defect it addresses.
H-N1: labels that echo without evidence, over-counting on the extended context classes (one step high on 7 of 15 cases), and the proof-top misses on mid drafts.
Span anchoring makes the count materially independent of the model's echo: the parser can verify each label against its span, and a label without a supporting span does not count.

Algorithmic change overview.
1. The reply schema's per-detail label arrays become arrays of objects: label plus quote, with the quote verified in the draft by the parser, reusing the parseIssues verification path.
2. countLeaves counts only span-verified labels; the count-derived band is then computed from evidence, not from the model's integer echo.
3. crossCheckTops upgrades from integer-versus-labels to integer-versus-evidence: a label without a supporting span drops from the count before banding, so the derived band tightens and the flag tier shrinks.
4. The coupling watch-list resolves by merge where covariance is confirmed (REC-H5): contextual invariant with negative requirement, observed problem evidence with current behaviour, worked example with the outcome proof, precedence with input-output contract, enumerated places with the renamed related feature interaction, work order with priority among asks, decision settled with agent conduct rule, disambiguated reference with non-goal.
   Each merge reduces double-counting variance and narrows the enum toward the REC-H6 safe zone.
5. The context union band re-anchors against outcome labels where available (the standing R3 ticket linkage), because the one-step-high over-count is a band-mapping question, not a leaf question.

Truth-data effect: the largest of all tracked items.
Span anchoring changes the reply shape; merges change leaf counts and bands; recalibration changes the context band mapping.
One RUBRIC_VERSION bump covers the batch, and the full truth re-derivation duty applies.
The few-shot examples regenerate with spans, under CR-8's disjointness and label-balance rules.

### CR-10: median-of-N aggregation plus agreement statistics (conditional)

Design concepts.
Median-of-N aggregation at the gate, and an agreement-statistics companion in both the product and evaluation lanes.

Research that backs it.
Single pointwise scores mask run-to-run noise; with 50 repeats, pairwise preferences flip 13.6 percent on average while mean pointwise gaps stay small (REC-B12).
Sampling diverse paths and selecting the most consistent answer is the published self-consistency mechanism (REC-E6), and Monte-Carlo rubric scoring validated against outcomes reaches Spearman 0.56 to 0.77 (REC-E4).
Kappa and ICC are the standard companions to pointwise scores (REC-E7, REC-E9), and the grounding pass already made them mandatory in future reports.

Defect it addresses.
H-N2: the product consumes one reply while the harness consumes three-run medians.
The measured case: identical calls returned totals 44, 0 and 13 (catalog-vague) and 0, 44 and 0 (rules-vague), so a single-run gate refresh is a lottery at the 55, 65 and 80 edges.

Algorithmic change overview.
1. The quick lane issues 3 parallel calls; each reply is cross-checked independently.
2. Validity requires at least 2 parseable replies; otherwise the run degrades to the single valid reply with a single-run tag, or yields no score.
3. The per-top score is the median of the valid replies; the median of an odd count of step-5 integers is itself step-5, so bands, the cross-check and the 25/50/25 weighted formula are untouched.
4. The gate consumes the median; the panel displays a stability tag: per-top spread (max minus min) and the verdict agreement share.
5. The evaluation lane adds ICC(2,1) absolute agreement per top across runs, and kappa against truth where the harness compares judges (REC-E9, REC-E7).
6. Plumbing: the quick path and the send-gate refresh gain an N-run loop; quickPending dedupes on the run set; LayeredScoreReport gains the companion block; freshness still keys on RUBRIC_VERSION.

Cost and guardrails.
One call is about 0.0012 USD at a 12.2 s median.
Parallel wall-clock stays near the 16.6 s p90; sequential execution breaches the 20 s median guardrail, so parallel execution is a design requirement.
Cost triples to about 0.0037 USD per gate refresh, and the latency guardrail must be re-registered for the parallel shape.
