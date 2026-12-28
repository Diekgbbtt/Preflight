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
| `corpus/generate-corpus.mjs` | Regenerates the frozen 10,073-row realistic corpus under the validated v4 definitions |
| `corpus/generate-stress-corpus.mjs` | Regenerates the frozen 1,755-row realistic stress corpus with new domains and new phrasings |
| `corpus/stress-domains.mjs` | 8 new stress domains split into 4 dev and 4 confirm domains, disjoint from the 31 v2 domains |
| `corpus/stress-templates.mjs` | 319 novel realistic stress frames and concrete briefs with constructive labels |
| `corpus/domains.mjs` | 31 domain packs split into 21 train, 5 calibration and 5 test domains |
| `corpus/templates.mjs` | Leaf, directive, scenario and vague sentence frames with explicit constructive labels |
| `corpus/v4-label-guard.mjs` | Deterministic v4 template label guards: code-only Surface, concrete What changes there, test-code changes, failure versus Conditional, Negative versus Contextual invariant, Worked example mechanisms and memory limits |
| `corpus/label-guard.check.mjs` | Standalone check that every template entry passes the v4 label guards |
| `corpus/consent.mjs` | Synthetic-owned consent records, real-consent validator, de-identification redaction and secret screen |
| `corpus/leakage-guard.mjs` | Exact and 0.7 Jaccard near-match leakage guard shared by generator and harness |
| `corpus/consent.check.mjs` | Standalone consent, redaction and secret-screen check |
| `corpus/corpus.check.mjs` | Standalone corpus invariant check: counts, splits, consent, provenance, labels, enriched definitions, support, duplicates and leakage guard metadata |
| `corpus/stress-corpus.check.mjs` | Standalone stress corpus invariant check: counts, domain and template novelty, consent, labels, leaf support and drafts |
| `corpus/audit-sample.mjs` | Deterministic stratified blind sample builder (122 rows, no labels or provenance) |
| `corpus/audit-report.mjs` | Independent-label agreement report against the frozen corpus labels |
| `corpus/audit/label-guide.md` | Validated v4 leaf definitions, exclusions, boundaries and decision conventions for the blind reviewer |
| `corpus/audit/blind-sample.json` | 122-row blind sample: ids, split and text only |
| `corpus/audit/independent-labels.json` | Final independent blind labels |
| `corpus/audit/audit-report.json` | Final audit report: 111 / 122 exact sets (90.98%), 95.92% micro F1, 95.60% macro F1, 11 disagreements |
| `corpus/audit-stress-sample.mjs` | Deterministic stratified blind sample builder for the stress corpus (122 rows, no labels or provenance) |
| `corpus/audit-stress-report.mjs` | Independent-label agreement report for the stress corpus |
| `corpus/audit/stress-blind-sample.json` | 122-row stress blind sample: ids, split and text only |
| `corpus/audit/stress-independent-labels.json` | Independent blind labels for the stress sample |
| `corpus/audit/stress-audit-report.json` | Stress audit report: 108 / 122 exact sets (88.52%), 95.27% micro F1, 96.62% macro F1, 14 disagreements |
| `corpus/audit/independent-labels-r1.json`, `audit-report-r1.json` | Pilot audit from the earlier guide revision |
| `eval/train-labeller.mjs` | Corpus manifest and leakage check, feature augmentation, L2 selection, F-beta 2 per-leaf thresholds, draft-level confidence calibration and model serialization |
| `eval/run-eval.mjs` | Mock evaluation harness with product baseline, rule-tier reference, pure and hybrid arms, stress, trigger, lifecycle, complexity, gate, adoption guard and corpus integrity checks |
| `eval/stress-boundary.mjs` | Read-only fallback-boundary stress test: rule versus learned-only versus calibrated fallback versus oracle, threshold sweeps, held-out corpus parts and scenario drafts, paired bootstrap intervals and learned-benefit guard |
| `eval/stress-realistic.mjs` | Dev/confirm realistic stress harness: rule, learned-only, calibrated, oracle, confidence-mode gate sweep, error analysis, paired bootstrap intervals and frozen fixture check |
| `eval/fixtures/stress-prompts.json` | Frozen 1,755-row novel stress corpus: 883 dev rows and 872 confirm rows over 8 new domains and 319 new templates |
| `eval/results/stress-realistic.json` | Raw realistic stress results and threshold sweeps |
| `eval/fixtures/part-corpus.json` | Frozen 10,073-row corpus: 6,824 train, 1,625 calibration, 1,624 test rows over 31 domains |
| `eval/results/results.json` | Raw evaluation results |
| `eval/results/boundary-stress.json` | Raw fallback-boundary stress results |
| `model/learned-tier-model.json` | Serialized primary model and calibrated policy (113,703 bytes) |
| `../shared/parts.mjs` | Shared deterministic part splitter with stable `pN` IDs and exact spans |
| `../shared/parts.check.mjs` | Standalone splitter check |

## Run

```sh
npm install --prefix prototype/learned-tier --no-audit --no-fund
node prototype/shared/parts.check.mjs
node prototype/learned-tier/corpus/consent.check.mjs
node prototype/learned-tier/corpus/label-guard.check.mjs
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
3. Audit choice: deterministic 122-row blind sample labelled by a fresh independent reviewer agent that saw only row ids, split, text and the validated v4 label guide; the same blind procedure covers the 122-row stress sample.
4. Feature choice: pure embedding plus 49 heads is primary; hybrid embedding plus 40 rule-leaf indicators is an ablation and is not selected.
5. Fallback choice: deterministic rule tier on missing model, encoder or scoring failure, an empty prediction or calibrated low confidence; confidence mode and threshold are selected on calibration draft units.
6. Threshold choice: F-beta 2 per-leaf thresholds on calibration leaf decisions, L2 selected on calibration leaf macro F1, min-fired draft confidence at 0.60 on calibration.
7. Activation choice: production integration remains rejected. The repaired-corpus run still fails the frozen evaluation gate on quick-score accuracy and the adoption guard, and the fallback-boundary stress analysis shows a failed learned-benefit guard; the deterministic rule tier remains the shipped path under ADR 0008 and ADR 0009.
8. Realistic stress choice: the domain-disjoint and template-disjoint stress splits show large learned-only gains over rule on novel phrasing. A dev-selected part-common mean-margin hybrid improves on locked confirm over both rule and learned-only, but still fails the frozen evaluation target, so activation stays rejected by ADR 0009.
9. Definition choice: the validated v4 leaf definitions are promoted into the label guide, both rubric snapshots, `core/src/rubric.ts` and prototype text generation. The old frozen labels were repaired under those definitions and guarded by deterministic template checks before retraining.

See `docs/adr/0006-learned-tier-runtime-data-and-fallback.md`, `docs/adr/0007-audited-realistic-corpus-clears-adoption-guard.md`, `docs/adr/0008-fallback-boundary-analysis-rejects-activation.md`, `docs/adr/0009-realistic-stress-prompts-part-consensus-gate.md`, `docs/research/leaf-attribute-redefinitions-v4-proposal.md`, `docs/measurements/learned-tier-v4-relabel-2026-12-24/results.md`, `docs/measurements/learned-tier-realistic-2026-12-23/results.md`, `docs/measurements/learned-tier-boundary-stress-2026-12-23/results.md` and `docs/measurements/learned-tier-realistic-stress-2026-12-23/results.md`.

## Result

The validated v4 definitions repair the frozen training labels under deterministic template guards.
The old conventions that treated UI pages as Surface, bare Fix and Add requests as Capability, generic UI changes as What changes there, and failure branches as Conditional are removed from both template banks.
The repaired corpus has 10,073 rows over 31 domains, split 6,824 train / 1,625 calibration / 1,624 test, with 403 multi-part scenario drafts and minimum leaf support 63 / 15 / 15.
The fresh independent blind audit has 111 / 122 exact label sets (90.98%), 94.44% micro precision, 97.45% micro recall, 95.92% micro F1, 95.60% macro F1 and 11 boundary disagreements.
The fresh stress blind audit has 108 / 122 exact label sets (88.52%), 95.27% micro F1, 96.62% macro F1 and 14 boundary disagreements.
Pure held-out leaf micro F1 is 83.73% and macro F1 is 84.81%, with zero zero-F1 leaves; hybrid is 84.42% micro and 84.58% macro.
The primary pure plus fallback system fails the frozen evaluation gate: quick suggestions reach 91.67% precision@3 and 38.32% recall@3, quick score reaches 86.67% top-pair accuracy with 15.80 weighted MAE against 100% and 3.73 for the rule-tier reference, deep questions reach 100% precision@3 and 35.42% recall@3, specificity delta is +0.20, stress max drop is 8.33% and stale trigger deliveries are zero.
The adoption guard fails: 34.78% non-fallback share (6 cascade cases and 2 study drafts) passes the share floor, but the non-fallback predictions miss the top tolerance check.
Corpus integrity passes: zero leakage, disjoint manifest, valid consent and a fresh independent audit matching the repaired corpus.
On the locked confirm stress split the dev-selected part-common mean-margin hybrid reaches 70.29% part leaf micro F1 against 27.55% for rule and 68.28% for learned-only, 81.90% draft leaf micro F1 against 64.40% for rule, and 11.22 weighted score MAE against 36.31 for rule.
The selected policy still fails the frozen evaluation target with 29.83 weighted MAE against 2.96 for rule, 39.13% all-tops tolerance against 100%, and 69.63% study leaf micro F1 against 85.86%.
The retrained model artifact has 49 heads, 18,865 parameters and 113,703 bytes; the live workbench passes its health, evaluation, 40-leaf evidence and disposal check.
The prototype dependency tree is 508 MB and the model cache is 23.7 MB, and the deep-review and rewrite consumers remain deterministic mocks.
The deterministic rule tier remains the fallback and reference path; production activation stays rejected under ADR 0008 and ADR 0009.
Follow-up on 2026-12-28: the operator ratified the experiment as successful and promoted the thin dependency-free runtime into `core` and extension packaging under ADR 0010.
The original ONNX evaluation harness and its 508 MB dependency tree stay in this prototype only for historical reproduction.
They are not in the extension binary.
