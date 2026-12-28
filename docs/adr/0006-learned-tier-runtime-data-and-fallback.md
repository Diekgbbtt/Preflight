# The learned tier stays local, fallback-guarded and inactive until it resolves evaluation drafts

Status: accepted (2026-12-23, measurement learned-tier-2026-12-23); superseded in part by ADR 0010 (2026-12-28)

Status note (2026-12-28): The decision text below is historical.
ADR 0010 promotes the learned tier into product source and extension packaging.
The deterministic rule tier supplies local warnings and a reference path.
The panel does not fall back to the rule tier when the learned tier fails.
Prototype paths named below live on the experiment branches named in the measurement summaries.

ADR 0005 retired the four-dimension rule tier and kept the deterministic layered rule tier free, instant and model-free.
The earlier shallow-head labeller was killed as a production candidate after its mock gate failure.
This delivery rebuilt the learned path to plan: a domain-disjoint 8,450-row constructive corpus, 49 calibrated shallow heads over local MiniLM embeddings, deterministic part spans, lifecycle and calibrated rule-tier fallback.
The rebuilt classifier improves held-out synthetic part-level leaf F1 to 75.41% micro for pure embeddings and 79.53% micro for the hybrid embedding plus rule-signal ablation, with zero zero-F1 leaves.
It still resolves no frozen evaluation draft without fallback: all 15 cascade cases, 8 study-kit drafts and 4 QUICK_SYSTEM examples fall back on low confidence.
The mock gate passes only because the fallback reproduces the deterministic rule-tier output, and the deployment adoption guard fails.

## Decisions worked out

1. **Runtime boundary:** the target is a local in-process Node worker in the extension host, using ONNX Runtime CPU with the quantized `Xenova/all-MiniLM-L6-v2` encoder (q8, 384 dimensions).
   The model artifact is pinned by hash and cached locally; no prompt or vector leaves the machine and no network call happens after model acquisition.
   Transformers.js Node exposes `cpu`, `coreml` and `webgpu` devices, not `wasm`; WebGPU is experimental on Node and a local service adds lifecycle and port complexity, so CPU worker is the selected boundary.
   Production packaging would ship a platform-pruned native runtime and the 23.7 MB model cache; the prototype dependency tree is 508 MB because it contains multi-platform binaries.
   The prototype runs in-process and records cache, bootstrap and dispose behavior, but it does not add the runtime dependency to the product packages.
2. **Data and privacy:** no real user prompts, study logs, recorded answers, workspace files or QUICK_SYSTEM examples were used for training.
   The corpus is a repository-authored constructive corpus of 8,450 parts over 25 domains, split by domain into 5,070 train, 1,690 calibration and 1,690 test rows.
   Labels come from template and domain-pack definitions, not rule-tier outputs; leakage against all frozen evaluation references is zero exact and zero high-similarity matches.
   Any future real-data corpus requires explicit opt-in, local de-identification, secret removal, domain-disjoint splits and independent human audit before it can replace this corpus.
3. **Feature decision:** the primary labeller is pure embedding plus 49 shallow heads, as planned.
   The hybrid ablation appends the 40 deterministic rule-tier leaf indicators as features; it is kept in the code and measured, not selected for production.
   The hybrid improves held-out synthetic leaf F1 by 4.12 points micro and 6.45 points macro, but it also resolves no evaluation draft without fallback, so it does not clear the adoption guard either.
4. **Fallback decision:** the deterministic rule tier is mandatory fallback when the model is unavailable, the encoder or scoring fails, or calibrated draft confidence is below the threshold.
   The threshold is calibrated on the calibration split only; for the pure model it selects 0.95 with 24.02% calibration coverage, 89.90% exact-row accuracy on kept rows and 95.45% kept leaf micro F1.
   The threshold is not tuned on evaluation fixtures; the frozen fixtures all fall below it, so fallback fires for 15 of 15 cascade cases, 8 of 8 study-kit drafts and 4 of 4 calibration examples.
5. **Activation decision:** the learned heads are not wired into `core`, the extension, the hook or product settings in this delivery.
   The deterministic rule tier remains the production path and the frozen reference baseline.
   The delivery stops before Phase 5 packaging and feature-flag rollout because the adoption guard fails: non-fallback share is 0% against a 20% requirement, and pure held-out leaf micro F1 is 75.41% against an 80% bar (hybrid is 79.53%).
   Resume production wiring only after a consented, independently audited realistic corpus clears the adoption guard and a real consumer trace can disagree with the map.
6. **Trigger negation stays separate:** the trigger state machine still has zero stale deliveries in the simulation, and the one-word negation staleness risk remains open because the labeller does not change trigger timing.

## Consequences

- `prototype/learned-tier/` contains the throwaway engine, corpus generator, training and calibration harness, model artifact and raw results.
- The deterministic rule-tier prototype remains the frozen reference and fallback; `core` is untouched.
- The blocker is domain/style transfer from the synthetic corpus to real evaluation fixtures, not the head layout, part splitter or lifecycle.
- The new harness corrects the earlier weighted-score MAE calculation: the old harness summed the per-case difference inside the per-top loop, triple-counting it.
  Corrected baseline weighted-score MAE is 8.53 and rule-tier is 3.73 on the 15-case suite; the gate direction is unchanged.
- A real deep-review or rewrite consumer trace remains open; the deterministic question and specificity consumers are still mock-only.
