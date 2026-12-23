# Learned-tier prototype (throwaway)

This directory is a throwaway delivery prototype for the local embedding plus 49 shallow-head draft-map labeller.
It is not production code and `core`, the extension and the hook are untouched.
The prototype runs local MiniLM embeddings on CPU, trains the 49 heads locally from a frozen domain-disjoint realistic corpus, and returns the same layered state contract as `prototype/rule-tier/`.
The evaluation harness makes no live generative model calls.

## What is here

| File | Purpose |
|---|---|
| `engine.mjs` | `createLearnedTierEngine`: deterministic part splitter, lazy local part embeddings, 49-head scoring, calibrated per-leaf thresholds, calibrated confidence fallback and dispose lifecycle |
| `heads.mjs` | 49-head layout (3 top, 6 detail, 40 leaf), three-state conditional targets, deterministic mini-batch Adam training, soft parent gating, per-leaf thresholds, confidence modes and part-level metrics |
| `embedder.mjs` | Local `Xenova/all-MiniLM-L6-v2` q8 384-d encoder adapter over Transformers.js with explicit CPU device and one-text-per-call vector consistency |
| `consumers.mjs` | Deterministic mock suggestion, deep-question and specificity consumers driven by the map |
| `corpus/generate-corpus.mjs` | Regenerates the frozen 10,072-row realistic corpus |
| `corpus/generate-stress-corpus.mjs` | Regenerates the frozen 1,755-row realistic stress corpus with new domains and new phrasings |
| `corpus/stress-domains.mjs` | 8 new stress domains split into 4 dev and 4 confirm domains, disjoint from the 31 v2 domains |
| `corpus/stress-templates.mjs` | 319 novel realistic stress frames and concrete briefs with constructive labels |
| `corpus/domains.mjs` | 31 domain packs split into 21 train, 5 calibration and 5 test domains |
| `corpus/templates.mjs` | Leaf, directive, scenario and vague sentence frames with explicit constructive labels |
| `corpus/consent.mjs` | Synthetic-owned consent records, real-consent validator, de-identification redaction and secret screen |
| `corpus/leakage-guard.mjs` | Exact and 0.7 Jaccard near-match leakage guard shared by generator and harness |
| `corpus/consent.check.mjs` | Standalone consent, redaction and secret-screen check |
| `corpus/corpus.check.mjs` | Standalone corpus invariant check: counts, splits, consent, provenance, labels, support, duplicates and leakage guard metadata |
| `corpus/stress-corpus.check.mjs` | Standalone stress corpus invariant check: counts, domain and template novelty, consent, labels, leaf support and drafts |
| `corpus/audit-sample.mjs` | Deterministic stratified blind sample builder (121 rows, no labels or provenance) |
| `corpus/audit-report.mjs` | Independent-label agreement report against the frozen corpus labels |
| `corpus/audit/label-guide.md` | Canonical leaf definitions and decision conventions for the blind reviewer |
| `corpus/audit/blind-sample.json` | 121-row blind sample: ids, split and text only |
| `corpus/audit/independent-labels.json` | Final independent blind labels |
| `corpus/audit/audit-report.json` | Final audit report: 113 / 121 exact sets, 97.31% micro F1, 98.25% macro F1, 8 disagreements |
| `corpus/audit-stress-sample.mjs` | Deterministic stratified blind sample builder for the stress corpus (122 rows, no labels or provenance) |
| `corpus/audit-stress-report.mjs` | Independent-label agreement report for the stress corpus |
| `corpus/audit/stress-blind-sample.json` | 122-row stress blind sample: ids, split and text only |
| `corpus/audit/stress-independent-labels.json` | Independent blind labels for the stress sample |
| `corpus/audit/stress-audit-report.json` | Stress audit report: 103 / 122 exact sets (84.43%), 93.45% micro F1, 97.66% macro F1, 19 disagreements |
| `corpus/audit/independent-labels-r1.json`, `audit-report-r1.json` | Pilot audit before the guide clarification |
| `eval/train-labeller.mjs` | Corpus manifest and leakage check, feature augmentation, L2 selection, F-beta 2 per-leaf thresholds, draft-level confidence calibration and model serialization |
| `eval/run-eval.mjs` | Mock evaluation harness with product baseline, rule-tier reference, pure and hybrid arms, stress, trigger, lifecycle, complexity, gate, adoption guard and corpus integrity checks |
| `eval/stress-boundary.mjs` | Read-only fallback-boundary stress test: rule versus learned-only versus calibrated fallback versus oracle, threshold sweeps, held-out corpus parts and scenario drafts, paired bootstrap intervals and learned-benefit guard |
| `eval/stress-realistic.mjs` | Dev/confirm realistic stress harness: rule, learned-only, calibrated, oracle, confidence-mode gate sweep, error analysis, paired bootstrap intervals and frozen fixture check |
| `eval/fixtures/stress-prompts.json` | Frozen 1,755-row novel stress corpus: 883 dev rows and 872 confirm rows over 8 new domains and 319 new templates |
| `eval/results/stress-realistic.json` | Raw realistic stress results and threshold sweeps |
| `eval/fixtures/part-corpus.json` | Frozen 10,072-row corpus: 6,824 train, 1,625 calibration, 1,623 test rows over 31 domains |
| `eval/results/results.json` | Raw evaluation results |
| `eval/results/boundary-stress.json` | Raw fallback-boundary stress results |
| `model/learned-tier-model.json` | Serialized primary model and calibrated policy (113,711 bytes) |
| `../shared/parts.mjs` | Shared deterministic part splitter with stable `pN` IDs and exact spans |
| `../shared/parts.check.mjs` | Standalone splitter check |

## Run

```sh
npm install --prefix prototype/learned-tier --no-audit --no-fund
node prototype/shared/parts.check.mjs
node prototype/learned-tier/corpus/consent.check.mjs
node prototype/learned-tier/corpus/corpus.check.mjs
node prototype/learned-tier/corpus/generate-corpus.mjs
node prototype/learned-tier/corpus/stress-corpus.check.mjs
node prototype/learned-tier/corpus/generate-stress-corpus.mjs
node prototype/learned-tier/corpus/audit-sample.mjs
# independent reviewer labels corpus/audit/blind-sample.json using label-guide.md
node prototype/learned-tier/corpus/audit-report.mjs
node prototype/learned-tier/corpus/audit-stress-sample.mjs
# independent reviewer labels corpus/audit/stress-blind-sample.json using label-guide.md
node prototype/learned-tier/corpus/audit-stress-report.mjs
node prototype/learned-tier/eval/run-eval.mjs
node prototype/learned-tier/eval/stress-boundary.mjs
node prototype/learned-tier/eval/stress-realistic.mjs
```

`generate-corpus.mjs` regenerates the frozen fixture and fails on duplicate ids, duplicate texts or missing consent.
The leakage guard removes exact and 0.7 Jaccard near matches against frozen evaluation references before freezing.
`audit-sample.mjs` withholds labels, origin and provenance; an independent reviewer writes `independent-labels.json` from the blind rows and `label-guide.md`.
`run-eval.mjs` embeds the corpus once with one text per call, trains the pure and hybrid models, calibrates on calibration draft units, evaluates the frozen fixtures, writes `eval/results/results.json` and updates `model/learned-tier-model.json`.
The model artifact is generated from the training split and calibration policy only; the evaluation fixtures never enter training.

## Decisions

1. Runtime choice: local in-process Node worker using ONNX Runtime CPU and quantized MiniLM q8 (384 dimensions); pinned local model cache, no network after model acquisition; platform pruning is still required for packaging.
2. Data choice: repository-authored synthetic realistic corpus over 31 domains with domain-disjoint splits, zero leakage, synthetic-owned consent records and no real user data; real-data consent validation and de-identification are implemented for future ingestion.
3. Audit choice: deterministic 121-row blind sample labelled by a fresh independent reviewer agent that saw only row ids, split, text and the label guide; pilot guide ambiguity was fixed before the final blind round.
4. Feature choice: pure embedding plus 49 heads is primary; hybrid embedding plus 40 rule-leaf indicators is an ablation and is not selected.
5. Fallback choice: deterministic rule tier on missing model, encoder or scoring failure, an empty prediction or calibrated low confidence; confidence mode and threshold are selected on calibration draft units.
6. Threshold choice: F-beta 2 per-leaf thresholds on calibration leaf decisions, L2 selected on calibration leaf macro F1, min-fired draft confidence at 0.65 on calibration.
7. Activation choice: the mechanical prototype gate passes, but the fallback-boundary stress analysis shows zero incremental quality benefit on frozen evaluation fixtures and a failed learned-benefit guard; production integration is rejected by ADR 0008 and the deterministic rule tier remains the shipped path.
8. Realistic stress choice: the new domain-disjoint and template-disjoint stress splits show large learned-only gains over rule on novel phrasing (+37.35 points confirm part micro F1) while the original draft-level confidence fallback discards them.
   A part-level rule-consensus hybrid validates on locked confirm (+1.73 points part micro F1, +9.17 exact rate over learned-only) but still fails the frozen evaluation target, so activation stays rejected by ADR 0009.

See `docs/adr/0006-learned-tier-runtime-data-and-fallback.md`, `docs/adr/0007-audited-realistic-corpus-clears-adoption-guard.md`, `docs/adr/0008-fallback-boundary-analysis-rejects-activation.md`, `docs/adr/0009-realistic-stress-prompts-part-consensus-gate.md`, `docs/measurements/learned-tier-realistic-2026-12-23/results.md`, `docs/measurements/learned-tier-boundary-stress-2026-12-23/results.md` and `docs/measurements/learned-tier-realistic-stress-2026-12-23/results.md`.

## Result

The frozen corpus has 10,072 rows over 31 domains, split 6,824 train / 1,625 calibration / 1,623 test, with 403 multi-part scenario drafts for draft-level calibration.
The final independent blind audit has 113 / 121 exact label sets (93.39%), 95.67% micro precision, 99.00% micro recall, 97.31% micro F1, 98.25% macro F1 and 8 boundary disagreements.
Pure held-out leaf micro F1 is 83.43% and macro F1 is 83.72%, with zero zero-F1 leaves; hybrid is 86.81% micro and 85.99% macro.
The primary pure plus fallback system passes all original and stricter gate checks with quick suggestions 95.83% precision@3 and 39.21% recall@3, quick score 100% top-pair accuracy and 3.73 corrected weighted MAE, deep questions 100% precision@3 and 35.42% recall@3, specificity delta +0.20, stress max drop 8.70% and zero stale trigger deliveries.
The adoption guard passes at 21.74% non-fallback share (4 cascade cases and 1 study draft), all five predictions exact on their three tops.
The five non-fallback units are single-sentence vague drafts; every multi-part evaluation draft still falls back to the deterministic rule tier.
The follow-up boundary stress test found 0 wins over the rule tier at every threshold, 23 of 23 calibrated leaf sets identical to the rule tier and a failed learned-benefit guard (0 improved, 0 distinct non-fallback outputs).
On the held-out synthetic corpus test split the learned heads beat the rule tier (leaf micro F1 83.43% versus 49.03%), but that is in-distribution and the fallback lowers it to 75.22%.
Production integration is therefore rejected in ADR 0008 and the rejection is reaffirmed in ADR 0009 after realistic stress prompts.
The prototype dependency tree is 508 MB and the model cache is 23.7 MB, and the deep-review and rewrite consumers remain deterministic mocks.
The deterministic rule tier remains the shipped path; the learned tier is a research artifact.
The new realistic stress corpus has 1,755 rows (883 dev, 872 confirm) over 8 new domains and 319 new templates with zero exact or near template matches to v2.
Its blind audit reaches 84.43% exact set agreement and 93.45% micro F1.
On locked confirm, learned-only beats rule by 37.35 points part micro F1 and 15.60 points draft micro F1, while the original calibrated draft-level fallback accepts only 4.13% of rows and stays near rule.
The dev-selected part-common rule-consensus hybrid beats learned-only on confirm part micro F1 (+1.73 points) and exact set rate (+9.17 points), but fails the frozen evaluation target (weighted MAE 20.78 against 2.96 for rule).
Production activation therefore remains rejected in ADR 0009.
