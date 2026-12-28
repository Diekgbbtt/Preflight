# The fallback-boundary analysis rejects production activation of the learned heads

Status: accepted (2026-12-23, measurement learned-tier-boundary-stress-2026-12-23); explanation refined by ADR 0009; activation rejection superseded for development promotion by ADR 0010 (2026-12-28)

Status note (2026-12-28): The decision text below is historical.
ADR 0010 supersedes the activation rejection for development promotion.
Prototype paths named below live on the experiment branches named in the measurement summaries.

ADR 0007 recorded a mechanical prototype-gate pass for the audited realistic corpus.
The follow-up question was whether the 49-head logistic regression actually delivers quality benefit over the deterministic rule tier once the fallback boundary is stressed.
The stress analysis ran read-only over the frozen model artifact, frozen corpus and frozen evaluation fixtures.
On the frozen evaluation fixtures the calibrated learned system is identical to the rule tier, the learned-only model is worse, and an oracle selector also equals the rule tier.
On the held-out synthetic corpus test split the learned heads strongly beat the rule tier, but the fallback lowers that learned-only quality.
Production activation is therefore rejected.

## Decisions worked out

1. **Incremental benefit guard:** a mechanical gate pass through fallback is not quality benefit.
   The new guard requires at least one evaluation-unit improvement over the deterministic rule tier, no evaluation unit worsened, and at least one distinct non-fallback leaf output.
   The guard fails: 0 improved units, 0 worsened units, 23 tied units, 23 of 23 calibrated leaf sets identical to the rule tier and 0 distinct non-fallback leaf sets.
2. **Frozen evaluation fixtures show zero benefit:** the calibrated system at threshold 0.65 equals the rule tier on all 23 units and on every metric.
   All five non-fallback units have the same leaf set, tops and zero weighted error as the rule tier.
   Learned-only has 0 wins, 11 ties and 12 losses by weighted error against the rule tier, with combined all-tops-within rate 60.87 percent versus 100 percent and weighted MAE 21.57 versus 2.96.
   The oracle selector picks the rule map on all 23 units, so the maximum possible incremental contribution is zero.
3. **Threshold sweep shows no winning region:** every threshold from 0 to 0.99 produces 0 wins over the rule tier.
   Thresholds from 0.10 to 0.60 add only losses; threshold 0.65 and above produces only ties.
   Lowering confidence does not reveal a better learned regime on the frozen evaluation distribution.
4. **Held-out synthetic corpus shows genuine in-distribution gains:** on 1,623 held-out test rows the learned-only leaf micro F1 is 83.43 percent against 49.03 percent for the rule tier, and gated is 75.22 percent.
   On 65 held-out multi-part scenario drafts, learned-only leaf micro F1 is 85.28 percent against 62.60 percent for the rule tier, and gated is 71.37 percent.
   These gains are template-aligned in-distribution results, not transfer to the frozen evaluation fixtures.
5. **Fallback lowers synthetic test quality:** at the calibrated 0.65 threshold, 440 test rows fall below the boundary and the fallback substitutes a 47.98 percent rule F1 for a 64.00 percent learned F1.
   On 38 below-threshold scenario drafts the fallback substitutes a 62.33 percent rule F1 for an 82.65 percent learned F1.
   Gated versus learned-only leaf micro F1 is -17.72 to -10.02 percentage points on scenario drafts and gated mean weighted error is +10.26 to +19.83 higher.
6. **Activation decision:** reject production integration of the learned heads.
   Keep the deterministic rule tier as the production path and fallback.
   Keep `core`, the extension, the hook and product dependencies unchanged.
   The learned-tier prototype remains a research artifact; revisit it only after a consented, human-audited out-of-distribution corpus passes the incremental benefit guard and has a real consumer trace.
7. **Trigger negation stays separate:** the one-word negation staleness risk is unchanged and unrelated to the labeller.

## Consequences

- `prototype/learned-tier/eval/stress-boundary.mjs` and `prototype/learned-tier/eval/results/boundary-stress.json` record the boundary stress analysis.
- `docs/measurements/learned-tier-boundary-stress-2026-12-23/results.md` records the quantitative answer, tables and limitations.
- The mechanical gate result and the historical reproduction remain in ADR 0007 and the realistic-corpus measurement, but the production activation decision from ADR 0007 is superseded by this ADR.
- `prototype/learned-tier/README.md` states the rejected production decision and the benefit guard.
- Future learned-tier work must show positive incremental quality on the frozen target distribution, not only a gate pass through fallback.
