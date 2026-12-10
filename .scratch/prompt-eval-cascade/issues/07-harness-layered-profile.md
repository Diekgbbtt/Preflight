# 07 - Eval harness extension for the layered profile

**What to build:** the standing measurement harness gains the layered product profile.
It grades through the layered contract with attribute labels, measures the cross-check reject rate of the count-derived cross-check on the existing test cases (the falsification gate), and turns on the dormant attribute-accuracy proxy metric that compares the emitted labels with the model's own integers.
The existing suites (t0 correctness, trajectories, delegation pair, quick benchmark) run against the layered profile at equal or greater scope.

**Blocked by:** 01, 02.

**Status:** ready-for-agent

- [ ] The harness's layered profile grades with the product prompt and the layered contract.
- [ ] The reject-rate measurement reports rejections and flags over the existing test cases.
- [ ] The attribute-accuracy proxy metric reports per-axis label-integer agreement.
- [ ] The standing regression gates still run and hold.
