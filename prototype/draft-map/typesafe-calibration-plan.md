# TypeSafe calibration and applicability plan (throwaway)

Status: completed, 2026-12-23. Outcome: both calibrated variants failed the quick score gate; see `docs/measurements/draft-map-typesafe-calibration-2026-12-23/results.md`.
This plan governed the TypeSafe follow-up experiment after the failed 40-question MVP report (`docs/measurements/draft-map-typesafe-2026-12-23/results.md`).

## Question

Does per-leaf threshold calibration on a separated calibration subset, with or without 7 detail-applicability Nouls gated in code, fix over-labelling and match or beat the current product path on the unchanged four-criterion gate at bounded complexity?

## Locked decisions

- Work stays on branch `feat/rule-tier-hierarchy`; the prototype remains throwaway and out of production.
- Calibration data: pinned `feat/draft-map-shallow-heads` commit `01a0e31`, path `prototype/learned-tier/eval/fixtures/part-corpus.json` (sha256 `30645eb384f990e8213741c97ecbce8c9762d491e04f95825e25ad2b5e9838e2`), `splits.calibration` (1,690 rows).
- Frozen subset: `eval/fixtures/calibration-subset.json`, selected by `eval/select-calibration-subset.mjs` with rule `calibration-subset-v1`: all 60 `vague-negative` rows, all 130 `combo-template` rows, one `leaf-template` row per canonical leaf per calibration domain (200 rows), and every 7th `realistic-template` row per domain capped at 20 per domain (100 rows).
  The subset has 490 rows, 98 per domain across 5 domains, all 40 leaves, 5 to 86 positive examples per leaf and at least 404 negatives per leaf, and no exact or normalized overlap with the 27 existing evaluation fixture drafts.
- Held-out gate: the existing fixtures stay untouched for threshold selection: 8 study-kit drafts, 15 cascade score cases, 2 deep-review pairs, 2 improved-prompt pairs, 4 QUICK examples for inspection, 96 stress rows and 6 trigger scenarios.
  The recorded product baselines and pass criteria stay unchanged, except the confirmed weighted-score MAE triple-count fix in `scoreMetrics`; corrected baseline is 8.53, and the earlier 25.6 and 37.8 values are recorded as errata.
- Question contracts: the 40-question leaf-only contract stays unchanged (`leaf-noul-v1`, question hash from the previous report).
  The 47-question contract adds 7 applicability Nouls (`leaf-applicability-noul-v1`), one for each of `systemContext`, `taskContext`, `functional`, `nonFunctional`, `target`, `consequents`, `successCriterions`.
  For the 47-question variant, code suppresses all leaves in a bucket when that bucket's applicability probability is below its calibrated threshold.
  Detail presence is still derived from present leaves, and conditional leaf rules are unchanged.
- Variant A (calibrated 40): 40 leaf Nouls with per-leaf thresholds.
- Variant B (calibrated 47): 47 Nouls with per-leaf thresholds plus per-bucket applicability thresholds.
- Threshold grid: `[0.05, 0.10, ..., 0.95]` (19 values).
- Leaf threshold rule: for each leaf, maximize F1 over the 490 calibration rows using that leaf's probability; ties choose the higher threshold; F1 is 0 when TP is 0.
  If a leaf has fewer than 2 positives or fewer than 2 negatives, use the global threshold chosen by maximizing leaf micro F1 over all leaves and rows, with the same higher-threshold tie-break.
- Applicability threshold rule: with that variant's leaf thresholds fixed, choose each bucket's applicability threshold from the grid to maximize that bucket's leaf micro F1 over calibration rows after suppression; ties choose the higher threshold.
  If a bucket has fewer than 2 rows with a gold leaf in it or fewer than 2 without, use the global applicability threshold chosen by maximizing overall leaf micro F1 with one common threshold across all buckets, with the same tie-break.
- Variant A calibrates leaf thresholds from the 40-question calibration responses; Variant B calibrates leaf and applicability thresholds from the 47-question calibration responses.
- No tuning of thresholds, criteria, question text or baselines on the gate fixtures. Do not change the policy after gate calls start.
- Live TypeSafe calls are approved on the new calibration subset texts and existing gate fixture drafts.
  Key source is `API_KEY_TYPESAFE` from `/Users/diekgbbtt/Preflight/.env` through `TYPESAFE_ENV_FILE`; never print or copy the key.
  Model is pinned to `jev-1.16.0`; calls fail closed; no response cache, vector store or new package dependencies.
- Skip prompt-injection and repeated-call reliability probes per owner.

## Decision rule

- Control is the recorded product baseline in the unchanged gate harness.
- Gate pass for a variant requires all checks: quick suggestions precision@3 and recall@3 at or above baseline; quick score top-pair accuracy at or above baseline and corrected weighted-score MAE at or below baseline; deep question precision@3 and recall@3 at or above baseline; improved-prompt specificity delta at or above baseline; stress max relative drop at most 20 percent; zero stale deliveries.
- Report both variants on the gate regardless of outcome, with leaf micro precision, recall and F1, detail presence, score errors, provider usage and lifecycle checks.
- Prefer the simpler passing variant: calibrated 40 over calibrated 47 when both pass.
- If neither passes, report the remaining errors and recommend stop or the next experiment; do not wire any variant into production.

## Steps

| Step | Action | Verification |
|---|---|---|
| 1 | Freeze plan, calibration subset and selection script | Subset counts, support, source hash, zero fixture overlap, plan committed before live calls |
| 2 | Fix weighted-score MAE triple count in `eval/run-eval.mjs` | Offline score metric check matches corrected baseline 8.53 |
| 3 | Extend provider for the 47-question applicability contract with strict validation | Offline request shape check emits 40 or 47 questions; 40-question hash matches previous `032b6a1fa7f0efe93a703d830d794b7e3cbe7263e8337d89f05894d88fe5aac3` |
| 4 | Extend engine for optional per-leaf thresholds and applicability gating | Mock provider check: gated leaf suppressed, ungated thresholds applied, default 40-question behavior unchanged |
| 5 | Add calibration runner and offline threshold selector | Offline dry validation on fixture shapes; threshold output deterministic |
| 6 | Live probe on one calibration row with both contracts | 40 and 47 answers valid, model matches, usage and latency recorded in `eval/results/calibration-probe.json` |
| 7 | Run full calibration subset: 490 rows x 2 contracts = 980 live calls | 0 failures; all row IDs match; model and answer counts valid; raw probabilities written |
| 8 | Select thresholds offline and freeze the policy | All 40 leaf thresholds and 7 applicability thresholds finite in-grid; support and selection metrics inspected; policy and calibration output committed before gate calls |
| 9 | Run calibrated variants A and B on the unchanged gate: 27 live calls each | 27 calls and 0 failures per variant; results written to variant files; all gate checks evaluated |
| 10 | Write experiment report with `measure-experiment-results`, update README and docs | Every report number matches raw results; no key material in diff; commits on `feat/rule-tier-hierarchy` |

## Feedback loops

- After subset creation: inspect row counts, domain balance, origin balance, per-leaf support and hash.
- After code changes: run offline shape and mock-engine checks; verify 40-question question hash unchanged before any live call.
- After probe: inspect answer counts, model, tokens, latency and probability scales; stop on any failure.
- After full calibration: verify 490 rows and 980 calls; inspect provider stats; run selector; inspect threshold spread, fallbacks and in-sample calibration leaf metrics before freezing.
- After gate: verify 27 calls per variant and 0 failures; compare printed gate summary to raw results; verify policy hashes stayed frozen.

## Out of scope

- Prompt-injection and repeated-call reliability probes.
- Production wiring, live deep/rewrite consumers, span localization or part-level classification.
- Tuning on the gate fixtures, the learned-tier test split, caching or new dependencies.
- Changes to the 40-question leaf definitions or the rubric scoring rules.
