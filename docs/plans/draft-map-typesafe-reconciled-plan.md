# TypeSafe reconciled evaluation plan (throwaway)

Status: completed, 2026-12-23. Outcome: fixed-0.7 passes the primary 11-case gate under median-of-3; both calibrated variants fail; see `docs/measurements/draft-map-typesafe-reconciled-2026-12-23/results.md`.
This plan governed the reconciliation and whole-draft calibration experiment after the critical harness audit.

## Question

After fixing the invalid gold label, reconciling the vague-draft and truth-band standards, matching repeated-run aggregation, and calibrating on a whole-draft corpus, does the TypeSafe draft-map path match or beat the current product baseline on the four-criterion gate?

## Locked decisions

- Work stays on branch `feat/draft-map-reconciled-eval`; the prototype stays throwaway and out of production.
- Gold fixture correction: move `Worked example` in `A-partial` from `taskContext` to `functional`.
- Vague-draft standard: a vague surface plus action states `What changes there` and changeReq 10.
  Add `What changes there` to the gold `target` labels of `A-vague` and `B-vague`.
- Primary cascade score pool: the 11 independently validated cases.
  The 4 self-derived vague cases are reported separately as a secondary pool; the 15-case union is also reported.
- Truth-band reconciliation: top truth values are label-derived bands.
  Snap label-free anchor truth values to the nearest reachable `deriveTops` band, with ties upward.
  This maps `guessed-file` context 5 to 10 and `rules-benchmark` successCriterions 10 to 15; all other truth stays unchanged.
  Baseline and treatments are scored against the same reconciled truth fixture.
- Whole-draft calibration corpus: pinned `feat/draft-map-shallow-heads` commit `f38f109`, path `prototype/learned-tier/eval/fixtures/part-corpus.json`, sha256 `7b2411b2d6b9497bb7a48c93e561aa05fa64d62f3f31dde3928d7c85a45f68b4`, calibration split.
  Build whole drafts from 1,625 rows: 1,290 single-row drafts and 65 multi-part drafts.
  Sort multi-part rows by `partIndex`, join texts with newline, and union gold leaves in canonical rubric order.
  The 1,355-draft corpus covers all 40 leaves with 15 to 486 positives and at least 869 negatives per leaf, and has zero exact or normalized overlap with the 27 evaluation fixture drafts.
- Frozen whole-draft corpus fixture: `eval/fixtures/whole-draft-calibration.json`; built by `eval/build-whole-draft-calibration.mjs` and committed before any live call.
- Threshold policy: same grid and rules as the previous calibration iteration.
  Grid 0.05 to 0.95 in steps of 0.05.
  Per-leaf thresholds maximize leaf F1 on the whole-draft corpus, ties upward; global micro-F1 fallback when positive or negative support is below 2.
  Applicability thresholds in the 47-question variant maximize bucket leaf micro F1 after suppression with leaf thresholds fixed, ties upward; global fallback below support 2.
- Question contracts: unchanged 40-question contract (`leaf-noul-v1`) and 47-question applicability contract (`leaf-applicability-noul-v1`, seven buckets).
- Arms on the gate: fixed-0.7 40-question reference, calibrated-40 Variant A, calibrated-47 Variant B.
- Repeated live runs: 3 repeats per arm on all 27 gate drafts (8 study-kit + 15 cascade + 4 QUICK examples), 81 calls per arm and 243 calls total.
  For score accuracy, aggregate each case's top scores by per-top median across the 3 runs, matching the recorded product baseline's per-case median.
  For leaf evidence, suggestions, deep questions, specificity and stress, aggregate leaf probabilities by per-leaf median across runs and rebuild the map with the engine policy.
  Report per-run tops and ranges.
  The recorded product baseline stays the per-case median from `docs/measurements/prompt-eval-cascade-2026-12-10/out-t0-product.json` (3 runs per case except one with 2), rescored against reconciled truth.
- Gate criteria stay unchanged: quick suggestions precision@3 and recall@3 at or above baseline; quick score top-pair accuracy at or above baseline and weighted-score MAE at or below baseline on the primary 11-case pool; deep questions precision@3 and recall@3 at or above baseline; specificity delta at or above baseline; stress max relative drop at most 20 percent; zero stale deliveries.
  Report all-15 and self-derived pools as secondary.
- Live TypeSafe calls are approved for the whole-draft calibration corpus, one probe draft, and 3 repeats of all three gate arms.
  Key stays in `/Users/diekgbbtt/Preflight/.env` under `API_KEY_TYPESAFE` through `TYPESAFE_ENV_FILE`; never print or copy it.
  Model stays `jev-1.16.0`; calls fail closed; zero new dependencies; no cache or vector store.
- Prompt-injection probes remain out of scope.

## Steps

| Step | Action | Verification |
|---|---|---|
| 1 | Fix gold fixture, add bucket validation, build reconciled cascade truth fixture, write this plan | Gold labels all belong to their buckets; reconciled truth has 11 validated and 4 self-derived cases; all truth tops are in the deriveTops codomain |
| 2 | Build whole-draft calibration fixture from pinned v2 corpus | 1,355 drafts, 40 leaves with support >= 2, zero fixture overlap, source sha256 recorded |
| 3 | Refactor engine to reuse the map reducer; add real per-draft median aggregation helper | Offline mock checks for 3-run median tops, median leaf probability, gating and dispose |
| 4 | Extend calibration scripts for configurable corpus/output paths | Offline dry run produces deterministic policy from synthetic probabilities |
| 5 | Update evaluation harness: reconciled truth primary validated pool, gold validation, repeated runs, configurable policy/output, corrected errata | Offline syntax and shape checks; 40-question question hash unchanged |
| 6 | Commit plan, fixtures, scripts and harness before live calls | No untracked fixture or plan changes remain |
| 7 | Live probe: one whole-draft calibration draft with both contracts | 40 and 47 answers valid; model matches; usage and latency recorded |
| 8 | Run 2,710 calibration calls (1,355 drafts x 40 and 47 contracts) | 0 failures; all row IDs accounted; raw probabilities written |
| 9 | Select thresholds offline and freeze policy | All 40 leaf thresholds and 7 applicability thresholds in grid; inspect support and in-sample metrics; commit calibration output and policy before gate |
| 10 | Run repeated gate: 3 arms x 3 repeats x 27 drafts = 243 calls | 0 failures; 81 calls per arm; per-run tops and median aggregation written for each arm |
| 11 | Write experiment report with `measure-experiment-results`; update README and docs | Every report number matches raw results; no key material; commits on `feat/draft-map-reconciled-eval` |

## Feedback loops

- After step 1: validate every gold label bucket and every truth top against the deriveTops codomain.
- After step 2: inspect draft count, multi-part count, leaf support, domain balance and zero overlap.
- After step 3: mock-run a 3-repeat median aggregation and verify gating and threshold behavior.
- After step 4: run calibration selection on a small synthetic input and verify deterministic thresholds.
- Before live calls: check no secret material in committed files and verify question contract hashes.
- After probe: confirm 40 and 47 answer counts, model, token usage and latency.
- After full calibration: verify calls, failures, row count; inspect threshold distribution and in-sample leaf metrics.
- After gate: verify 81 calls and 0 failures per arm, 3 run vectors per draft, and compare printed summary with raw results.

## Out of scope

- Production wiring, new dependencies, response caching, span localization and prompt-injection probes.
- Tuning thresholds, criteria or question text on the gate fixtures.
- Changing the product quick-lane rubric or the historical v3h truth file.
- Treating the synthetic whole-draft corpus as independent human truth.
