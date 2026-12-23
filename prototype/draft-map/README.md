# Draft-map MVP prototype (throwaway)

This directory is a throwaway prototype for the shared neurosymbolic draft-map algorithm. It is not production code and it is not wired into `core`, the extension or either review lane.

## Prototype question

Does one TypeSafe decision request with whole-draft leaf Nouls, calibrated thresholds and an optional 47-question applicability variant match or beat the current product path on the existing four-criterion gate at lower complexity than the failed embedding MVP?

The prototype measures:

- live TypeSafe leaf-presence probabilities, calibration transfer and applicability gating;
- the minimum-word-delta plus fixed-delay trigger state model;
- error propagation through symbolic missing-leaf ranking;
- provider lifecycle, failures, token usage, latency and cost.

## Files

| File | Purpose |
|---|---|
| `draft-map.mjs` | Pure orchestration: rubric snapshot loading, symbolic top scoring, missing-leaf ranking, provider call and deterministic label perturbation |
| `typesafe.mjs` | TypeSafe request builder for the 40-question and 47-question contracts, env-file key loader, direct HTTP provider and strict response validation |
| `trigger.mjs` | Pure trigger state machine: word delta, delay, coalescing, stale discard and dispose |
| `rubric-snapshot.json` | Generated from `core/src/rubric.ts`; leaf labels, conditional flags, synonyms, definitions, ambiguous counterparts and bands |
| `logic-demo.html` | Single double-clickable logic prototype: free play, state display, guided trigger walkthroughs and frozen TypeSafe draft maps |
| `typesafe-request-contract.md` | Recorded TypeSafe request contract and decisions |
| `typesafe-mvp-plan.md` | Plan followed for the TypeSafe prototype |
| `typesafe-calibration-plan.md` | Plan followed for the calibration and applicability iteration |
| `eval/run-eval.mjs` | Evaluation harness with live leaf calls and mocked consumers; accepts `fixed-40`, `calibrated-40` or `calibrated-47` |
| `eval/run-calibration.mjs` | Live calibration runner for the frozen 490-row subset and both question contracts |
| `eval/calibrate-thresholds.mjs` | Offline threshold selector using the pre-registered grid and F1 rules |
| `eval/select-calibration-subset.mjs` | Deterministic selector for the frozen calibration subset |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, calibration examples and `calibration-subset.json` |
| `eval/results/results.json` | Raw fixed-0.7 evaluation output |
| `eval/results/probe.json` | One-draft live probe summary |
| `eval/results/calibration-probabilities.json` | Raw calibration probabilities for both contracts |
| `eval/results/calibrated-policy.json` | Frozen calibrated thresholds and selection metrics |
| `eval/results/calibrated-40-results.json` | Gate output for Variant A |
| `eval/results/calibrated-47-results.json` | Gate output for Variant B |

## Lifecycle and memory

1. `createTypeSafeProvider()` loads `API_KEY_TYPESAFE` and builds 40 leaf Noul questions, or 47 questions when `includeApplicability` is true. It reads no draft until `classify` runs.
2. `engine.analyzeDraft(text)` sends one `POST /v1/systemone` request to `jev-1.16.0` with the draft text and rubric version.
3. The provider validates the response model, every answer key, answer type and probability range. Any error throws and publishes no map.
4. Code applies the configured leaf thresholds and optional applicability thresholds, derives detail counts and top bands, ranks missing leaves and excludes conditional leaves from suggestions.
5. `engine.dispose()` blocks further runs and disposes the provider. No vectors, draft text or response cache remain in the engine.

## Run

```sh
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env node prototype/draft-map/eval/run-eval.mjs calibrated-40
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env node prototype/draft-map/eval/run-eval.mjs calibrated-47
```

The calibration pipeline can be rerun with `eval/run-calibration.mjs` and `eval/calibrate-thresholds.mjs`.
The key must be available as `API_KEY_TYPESAFE` in the environment or in the env file named by `TYPESAFE_ENV_FILE`.
The prototype does not print or store the key.

Open `prototype/draft-map/logic-demo.html` by double-click for the interactive trigger and frozen TypeSafe draft-map walkthrough.

## Result

The fixed-0.7 40-question gate and both calibrated variants fail on quick score accuracy.
Variant A (calibrated 40) scores 75.56% top-pair accuracy against the 95.56% baseline; Variant B (calibrated 47) scores 68.89%.
Leaf precision improves, but the calibrated thresholds shift the band scores and the 47-question applicability gate adds input tokens without fixing the gate.
See `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md` for the calibration report.
The original fixed-threshold report is `docs/measurements/draft-map-typesafe-2026-12-23/results.md`.
The previous embedding MVP result is recorded in `docs/measurements/draft-map-mvp-2026-12-22/results.md`.
