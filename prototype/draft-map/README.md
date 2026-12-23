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
| `logic-demo.html` | Live workbench page served by `server.mjs`: seeded drafts, live TypeSafe map display and browser-owned draft evaluation lifecycle |
| `server.mjs` | Local zero-dependency HTTP backend: static workbench, health endpoint and stateless live TypeSafe evaluate endpoint |
| `typesafe-request-contract.md` | Recorded TypeSafe request contract and decisions |
| `typesafe-mvp-plan.md` | Plan followed for the TypeSafe prototype |
| `typesafe-calibration-plan.md` | Plan followed for the calibration and applicability iteration |
| `typesafe-reconciled-plan.md` | Plan followed for truth reconciliation, repeated runs and whole-draft calibration |
| `eval/build-reconciled-truth.mjs` | Builds the reconciled cascade truth overlay and case pools |
| `eval/build-whole-draft-calibration.mjs` | Builds whole drafts from the pinned learned-tier v2 calibration split |
| `eval/run-eval.mjs` | Evaluation harness with reconciled truth, gold validation, repeated-run median aggregation and live leaf calls |
| `eval/run-calibration.mjs` | Live calibration runner for a frozen corpus and both question contracts |
| `eval/calibrate-thresholds.mjs` | Offline threshold selector using the pre-registered grid and F1 rules |
| `eval/select-calibration-subset.mjs` | Deterministic selector for the older 490-row calibration subset |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, calibration examples, reconciled truth and whole-draft calibration corpus |
| `eval/results/results.json` | Raw pre-reconciliation fixed-0.7 evaluation output |
| `eval/results/probe.json` | One-draft live probe summary |
| `eval/results/calibration-probabilities.json` | Raw partial-row calibration probabilities |
| `eval/results/calibrated-policy.json` | Frozen partial-row calibrated thresholds |
| `eval/results/calibrated-40-results.json` | Previous gate output for Variant A |
| `eval/results/calibrated-47-results.json` | Previous gate output for Variant B |
| `eval/results/whole-draft-calibration-probabilities.json` | Raw whole-draft calibration probabilities |
| `eval/results/whole-draft-calibrated-policy.json` | Frozen whole-draft calibrated thresholds |
| `eval/results/whole-draft-fixed-40-results.json` | Median-of-3 gate output for fixed-0.7 |
| `eval/results/whole-draft-calibrated-40-results.json` | Median-of-3 gate output for Variant A |
| `eval/results/whole-draft-calibrated-47-results.json` | Median-of-3 gate output for Variant B |

## Lifecycle and memory

1. `createTypeSafeProvider()` loads `API_KEY_TYPESAFE` and builds 40 leaf Noul questions, or 47 questions when `includeApplicability` is true. It reads no draft until `classify` runs.
2. `engine.analyzeDraft(text)` sends one `POST /v1/systemone` request to `jev-1.16.0` with the draft text and rubric version.
3. The provider validates the response model, every answer key, answer type and probability range. Any error throws and publishes no map.
4. Code applies the configured leaf thresholds and optional applicability thresholds, derives detail counts and top bands, ranks missing leaves and excludes conditional leaves from suggestions.
5. `engine.dispose()` blocks further runs and disposes the provider. No vectors, draft text or response cache remain in the engine.

## Run

### Live workbench

```sh
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env node prototype/draft-map/server.mjs
```

Open `http://127.0.0.1:4317` in a browser.
The server uses `TYPESAFE_ENV_FILE` or an environment `API_KEY_TYPESAFE` and fails closed if the key is missing.
The key stays server-side and is never sent to the browser or logged.

The workbench uses the fixed-0.7 40-question contract and `jev-1.16.0`.
The browser owns the draft evaluation lifecycle: minimum word delta, 800 ms debounce, in-flight run, stale-result discard, reset and dispose.
The backend exposes `GET /api/health`, `GET /` or `/logic-demo.html`, and a stateless `POST /api/evaluate` with `{ "text": "..." }`.
Each qualifying edit that starts a run makes one live TypeSafe request.
Server shutdown disposes the engine and provider.

### Evaluation harness

```sh
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env node prototype/draft-map/eval/run-eval.mjs fixed-40
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env DRAFT_MAP_REPEATS=3 node prototype/draft-map/eval/run-eval.mjs calibrated-40
```

The calibration pipeline can be rerun with `eval/run-calibration.mjs` and `eval/calibrate-thresholds.mjs`.
The key must be available as `API_KEY_TYPESAFE` in the environment or in the env file named by `TYPESAFE_ENV_FILE`.
The prototype does not print or store the key.

## Result

After the gold label fix, reconciled truth, primary 11-case validated pool and median-of-3 aggregation, fixed-0.7 40-question is the first arm to pass the primary gate.
It ties the baseline top-pair accuracy at 93.94% (31 / 33) and lowers weighted-score MAE to 8.91 against 9.82.
It still fails the all-15 pool (88.89% against 95.56%) and the self-derived vague pool (75.00% against 100.00%).
The calibrated-40 and calibrated-47 variants both fail the primary gate at 78.79% top-pair accuracy; the 47-question gate adds 18.42% input tokens without gain.
See `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md` for the reconciled report.
The earlier partial-row calibration report is `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md`.
The original fixed-threshold report is `docs/measurements/draft-map-typesafe-2026-12-23/results.md`.
The previous embedding MVP result is recorded in `docs/measurements/draft-map-mvp-2026-12-22/results.md`.
