# Draft-map MVP prototype (throwaway)

This directory is a throwaway prototype for the shared neurosymbolic draft-map algorithm. It is not production code and it is not wired into `core`, the extension or either review lane.

## Prototype question

Does one TypeSafe decision request, containing 40 whole-draft leaf Noul questions with thorough leaf definitions, match or beat the current product path on the existing four-criterion gate at lower complexity than the failed embedding MVP?

The prototype measures:

- live TypeSafe leaf-presence probabilities and over-labelling behavior;
- the minimum-word-delta plus fixed-delay trigger state model;
- error propagation through symbolic missing-leaf ranking;
- provider lifecycle, failures, token usage, latency and cost.

## Files

| File | Purpose |
|---|---|
| `draft-map.mjs` | Pure orchestration: rubric snapshot loading, symbolic top scoring, missing-leaf ranking, provider call and deterministic label perturbation |
| `typesafe.mjs` | TypeSafe request builder, env-file key loader, direct HTTP provider and strict response validation |
| `trigger.mjs` | Pure trigger state machine: word delta, delay, coalescing, stale discard and dispose |
| `rubric-snapshot.json` | Generated from `core/src/rubric.ts`; leaf labels, conditional flags, synonyms, definitions, ambiguous counterparts and bands |
| `logic-demo.html` | Single double-clickable logic prototype: free play, state display, guided trigger walkthroughs and frozen TypeSafe draft maps |
| `typesafe-request-contract.md` | Recorded TypeSafe request contract and decisions |
| `typesafe-mvp-plan.md` | Plan followed for the TypeSafe prototype |
| `eval/run-eval.mjs` | Evaluation harness with live leaf calls and mocked consumers |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, recorded QA baselines and calibration examples |
| `eval/results/results.json` | Raw evaluation output |
| `eval/results/probe.json` | One-draft live probe summary |

## Lifecycle and memory

1. `createTypeSafeProvider()` loads `API_KEY_TYPESAFE` and builds 40 leaf Noul questions. It reads no draft until `classify` runs.
2. `engine.analyzeDraft(text)` sends one `POST /v1/systemone` request to `jev-1.16.0` with the draft text and rubric version.
3. The provider validates the response model, all 40 answer keys, answer type and probability range. Any error throws and publishes no map.
4. Code applies `leafPresentThreshold = 0.7`, derives detail counts and top bands, ranks missing leaves and excludes conditional leaves from suggestions.
5. `engine.dispose()` blocks further runs and disposes the provider. No vectors, draft text or response cache remain in the engine.

## Run

```sh
TYPESAFE_ENV_FILE=/Users/diekgbbtt/Preflight/.env node prototype/draft-map/eval/run-eval.mjs
```

The key must be available as `API_KEY_TYPESAFE` in the environment or in the env file named by `TYPESAFE_ENV_FILE`. The prototype does not print or store the key.

Open `prototype/draft-map/logic-demo.html` by double-click for the interactive trigger and frozen TypeSafe draft-map walkthrough.

## Result

The evaluation gate fails on quick score accuracy. The TypeSafe path passes quick suggestions, deep questions, specificity (tied), stress and stale-delivery checks. See `docs/measurements/draft-map-typesafe-2026-12-23/results.md` for the experiment report and `eval/results/results.json` for all raw outputs.

The previous embedding MVP result is recorded in `docs/measurements/draft-map-mvp-2026-12-22/results.md`.
