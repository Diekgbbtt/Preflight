# TypeSafe draft-map MVP plan (throwaway)

Status: completed, 2026-12-23. Outcome: implementation and report completed; gate failed on quick score accuracy. This plan governed the TypeSafe replacement for the failed embedding labeller.

## Fixed question

Does one TypeSafe decision request, containing 40 whole-draft leaf Nouls with thorough leaf definitions, match or beat the current product path on the existing four-criterion gate at lower complexity than the embedding MVP?

## Locked decisions

- One `POST /v1/systemone` call per `analyzeDraft` call.
- Model pinned to `jev-1.16.0`.
- Exactly 40 leaf Noul questions: 37 detail leaves and 3 proof leaves.
- No detail-applicability questions. Detail presence is derived from passing leaves.
- Whole-draft leaf probabilities only. No part-level spans and no localization call.
- One starting threshold: `leafPresentThreshold = 0.7`.
- Conditional leaves may be present. Code excludes them from missing-leaf suggestions.
- State contains only draft text and rubric version. Each question carries its own leaf definition and criteria.
- Direct HTTP with built-in `fetch`. Zero runtime dependencies.
- Fail closed on HTTP errors, timeouts, model mismatch, missing answers, wrong answer types or out-of-range probabilities.
- No local vector store, no response cache, no key logging. Key comes from `API_KEY_TYPESAFE` via `TYPESAFE_ENV_FILE`.
- Reuse the existing fixtures, baseline recordings, mocked consumers, stress block, trigger tests and four-criterion gate.
- Do not tune thresholds, criteria or prompts on the evaluation gate fixtures.

## Steps

| Step | Action | Verification |
|---|---|---|
| 1 | Record decisions and write this plan | Design record and plan committed before code edits |
| 2 | Enrich the rubric snapshot with ambiguous counterparts from `docs/research/cascade-attribute-collection.md` | All 37 detail leaves map to a counterpart or `null`; proof leaves remain unchanged |
| 3 | Add `typesafe.mjs` provider: request builder, env-file key loader, direct HTTP call, response validation, provider metadata | Offline request shape check passes; key value never printed |
| 4 | Simplify `draft-map.mjs`: remove embedding and detail discrimination, consume provider probabilities, keep symbolic scoring and perturbation | Module loads; `ALL_LEAVES` count is 40; no embedding dependency |
| 5 | Remove `embedder.mjs` and package dependency; update README | `package.json` has no dependencies; `node_modules` removed from prototype |
| 6 | Live probe on one seeded draft (`A-vague`) using the full 40-question contract | All 40 answers valid; model matches; tokens, latency and top probabilities recorded |
| 7 | Update eval harness for provider metadata, single threshold, complexity and lifecycle; keep four criteria, stress and trigger blocks | Harness runs without embedding imports |
| 8 | Run full live evaluation on existing fixtures and write raw results | 27 provider calls succeed; `eval/results/results.json` written |
| 9 | Write experiment report with `measure-experiment-results` template | `docs/measurements/draft-map-typesafe-2026-12-23/results.md` plus results copy |
| 10 | Refresh frozen demo snapshot and README result pointer; run final check | Demo HTML parses; report matches raw results; git diff contains no key |

## Feedback loops

- After step 2: inspect snapshot leaf counts and ambiguous mapping before writing provider code.
- After step 4: run a local shape check on the request builder without network.
- After step 6: inspect probe response summary before any full evaluation call.
- After step 8: compare printed gate summary with raw `results.json`; verify counts and metrics match.
- After step 9: cross-check every report number against raw results.

## Out of scope

- Production wiring, extension UI changes, spec or glossary amendments.
- Detail-applicability gating, span localization, per-leaf threshold calibration and caching.
- Model aliases, multi-model comparison or prompt tuning on the gate set.
