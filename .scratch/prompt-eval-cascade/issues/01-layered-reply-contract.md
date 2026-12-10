# 01 - Layered reply contract and weighted score (expand)

**What to build:** the evaluation system gains the layered reply contract beside the flat one, opt-in, with the product behavior unchanged until ticket 02 flips it.
A caller can grade a layered reply: every top and detail integer validated (0-20, steps of 5, all present), the per-detail attribute labels accepted as an additive field, each top cross-checked against its count-derived band from the reported leaves, a reply more than one step off rejected or flagged with no score, and the weighted collective score computed as context 25, changeReq 50, successCriterions 25 with each top proportionally scaled into its weight band.
Freshness keys on the bumped `RUBRIC_VERSION`, so a stale score from the older rubric never gates a send.

**Blocked by:** None - can start immediately.

**Status:** ready-for-agent

- [ ] A layered reply with valid tops and details parses to a weighted 0-100 score with unchanged level thresholds.
- [ ] A top integer more than one step from its count-derived band is rejected or flagged and yields no score.
- [ ] A reply missing a top, a detail, or carrying a non-step integer is rejected as malformed.
- [ ] The attribute-label field parses as string arrays per detail and tolerates its absence.
- [ ] A score produced under the old rubric version is not fresh for the new one.
