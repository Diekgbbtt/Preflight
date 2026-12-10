# 08 - Observability wiring for grader, rejection and cross-check outcomes

**What to build:** every grader call, every rejection and every cross-check outcome lands on the trace seam, so the langfuse wiring in the extension records the evaluation system's behavior.
A rejected reply, a flagged reply and an accepted reply are distinguishable events with their count-derived bands.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] A grader call emits a trace event with mode, model and prompt hash.
- [ ] A rejected reply emits a distinguishable trace event with the offending top and its count-derived band.
- [ ] A flagged reply emits a distinguishable trace event with both integers.
- [ ] The trace stays fail-soft and never fails a review.
