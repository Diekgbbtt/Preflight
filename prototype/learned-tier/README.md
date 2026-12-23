# Learned-tier prototype (throwaway)

This directory is a throwaway delivery prototype for the local embedding plus 49 shallow-head draft-map labeller.
It is not production code and `core`, the extension and the hook are untouched.
The prototype runs local MiniLM embeddings on CPU, trains the 49 heads locally from a frozen constructive corpus, and returns the same layered state contract as `prototype/rule-tier/`.
It makes no live generative model calls.

## What is here

| File | Purpose |
|---|---|
| `engine.mjs` | `createLearnedTierEngine`: deterministic part splitter, lazy local part embeddings, 49-head scoring, calibrated per-leaf thresholds, exact layered state, deterministic rule-tier fallback and dispose lifecycle |
| `heads.mjs` | 49-head layout (3 top, 6 detail, 40 leaf), three-state conditional targets, deterministic mini-batch Adam training, soft parent gating, per-leaf thresholds, confidence and part-level metrics |
| `embedder.mjs` | Local `Xenova/all-MiniLM-L6-v2` q8 384-d encoder adapter over Transformers.js with explicit CPU device |
| `consumers.mjs` | Deterministic mock suggestion, deep-question and specificity consumers driven by the map |
| `corpus/generate-corpus.mjs` | Regenerates the frozen 8,450-row corpus |
| `corpus/domains.mjs` | 25 domain packs split into 15 train, 5 calibration and 5 test domains |
| `corpus/templates.mjs` | Leaf, combo and realistic prompt templates |
| `eval/train-labeller.mjs` | Corpus manifest and leakage check, feature augmentation, L2 selection, per-leaf threshold calibration, fallback confidence calibration, model serialization |
| `eval/run-eval.mjs` | Mock evaluation harness with product baseline, deterministic rule-tier reference, pure and hybrid ablations, stress, trigger, lifecycle and complexity blocks |
| `eval/fixtures/part-corpus.json` | Frozen 8,450-row corpus: 5,070 train, 1,690 calibration, 1,690 test rows |
| `eval/results/results.json` | Raw evaluation results |
| `model/learned-tier-model.json` | Serialized primary model and calibrated policy (113,682 bytes) |
| `../shared/parts.mjs` | Shared deterministic part splitter with stable `pN` IDs and exact spans |
| `../shared/parts.check.mjs` | Standalone splitter check |

## Run

```sh
npm install --prefix prototype/learned-tier --no-audit --no-fund
node prototype/shared/parts.check.mjs
node prototype/learned-tier/corpus/generate-corpus.mjs
node prototype/learned-tier/eval/run-eval.mjs
```

`run-eval.mjs` embeds the corpus once, trains the pure and hybrid models, calibrates on the calibration split, evaluates the frozen fixtures, writes `eval/results/results.json` and updates `model/learned-tier-model.json`.
The model artifact is generated from the training split and calibration policy only; the evaluation fixtures never enter training.

## Decisions

1. Runtime choice: local in-process Node worker using ONNX Runtime CPU and quantized MiniLM q8 (384 dimensions); pinned local model cache, no network after model acquisition.
2. Data choice: no real user data or study logs; frozen constructive corpus with domain-disjoint splits and zero leakage against frozen evaluation fixtures.
3. Feature choice: pure embedding plus 49 heads is primary; hybrid embedding plus 40 rule-leaf indicators is an ablation.
4. Fallback choice: deterministic rule tier on missing model, encoder/scoring failure or calibrated low confidence.
5. Activation choice: do not wire the learned heads into production until the adoption guard passes; deterministic rule tier stays in production.
6. Part handling: shared deterministic splitter with exact spans and part IDs; per-part evidence is kept; rule-tier lexicon gating stays unchanged.

See `docs/adr/0006-learned-tier-runtime-data-and-fallback.md` and `docs/measurements/learned-tier-2026-12-23/results.md`.

## Result

The primary system (pure embeddings plus 49 heads plus rule-tier fallback) passes the frozen mock gate and the stricter rule-tier comparison.
That pass comes entirely from fallback: all 15 cascade cases, 8 study-kit drafts and 4 QUICK_SYSTEM examples fall back on low confidence.
The adoption guard fails with 0% non-fallback resolution, so production activation is rejected.
Held-out synthetic test leaf micro F1 is 75.41% for pure and 79.53% for hybrid; the previous failed prototype was 51.78% micro with ten zero-F1 leaves.
The 508 MB prototype dependency tree and 23.7 MB model cache remain packaging costs; the deterministic rule tier remains the shipped path.
