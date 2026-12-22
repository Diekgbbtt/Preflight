# Draft-map shallow-head labeller prototype (throwaway)

This directory is a throwaway prototype for the shared neurosymbolic draft-map algorithm.
It is not production code and it is not wired into `core`, the extension or either review lane.

## Prototype question

Does a two-phase draft-map labeller match or beat the current product path on quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity at bounded complexity?

The labeller has two phases:

1. One lazy local embedding per draft part with real pretrained MiniLM vectors.
2. 49 shallow hierarchical heads over that vector: 3 top heads, 6 detail heads and 40 leaf heads.

The prototype measures:

- part-level leaf, detail and top accuracy on a frozen train, calibration and test split;
- soft parent gating and three-state conditional leaf supervision;
- the symbolic top and missing-leaf path consuming the predicted labels;
- the minimum-word-delta plus fixed-delay trigger state model;
- error propagation through symbolic missing-leaf ranking;
- in-memory model and vector lifecycle tied to the owning process.

## Files

| File | Purpose |
|---|---|
| `heads.mjs` | 49-head layout, three-state target builder with conditional masking, deterministic Adam training, soft-gated scoring, flat ablation, part-level metrics and calibration |
| `draft-map.mjs` | Pure orchestration: rubric snapshot loading, lazy part embedding, shallow-head scoring, symbolic top derivation, missing-leaf ranking and deterministic label perturbation |
| `embedder.mjs` | Real local encoder adapter over `@huggingface/transformers` and `Xenova/all-MiniLM-L6-v2` (q8, 384 dimensions) |
| `trigger.mjs` | Pure trigger state machine: word delta, delay, coalescing, stale discard and dispose |
| `rubric-snapshot.json` | Generated from `core/src/rubric.ts`; leaf labels, conditional flags, synonyms, definitions and bands |
| `logic-demo.html` | Single double-clickable logic prototype: free play, state display and guided trigger walkthroughs |
| `eval/train-labeller.mjs` | Corpus loader, split manifest, leakage check, L2 selection, calibration policy search and test evaluation |
| `eval/fixtures/part-corpus.json` | Frozen 385-row part corpus: 220 train, 81 calibration, 84 test rows across ten synthetic domains |
| `eval/run-eval.mjs` | Deterministic mocked evaluation harness with hierarchical treatment and flat ablation |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, recorded QA baselines and calibration examples |
| `eval/results/results.json` | Raw evaluation output |

## Architecture decisions

- Leaf scoring uses locally trained logistic heads over the 384-d MiniLM part vector.
- A leaf fires when its gated probability clears `leafThreshold`, or when its raw probability clears `fallbackThreshold` as a standalone fallback path.
- Soft gating adds parent logit priors to the leaf logit: `zLeaf + alphaDetail * zDetail + alphaTop * zTop`. There is no hard stop on parent labels.
- Top scores stay symbolic through `deriveTops`. Top and detail heads act as priors and part-level diagnostics.
- Three-state leaf supervision marks stated leaves as positive, not-stated leaves as negative, and masks conditional absent leaves when their bucket has no stated leaf in that part. This implements stated-only conditional leaves: absence neither helps nor hurts.
- The flat 49-head ablation uses the same trained model without parent priors or the fallback path.
- The corpus splits are frozen and disjoint. Train updates weights, calibration selects thresholds and gating, test is reported once as held-out part-level quality. No evaluation draft, cascade case or QUICK_SYSTEM example appears in the corpus.

## Lifecycle and memory

1. `createEmbedder()` creates the encoder adapter.
2. `createDraftMapEngine({ embedder, model })` binds a trained shallow-head model. `bootstrap()` validates the 49-head layout without encoding leaf prototypes.
3. `engine.analyzeDraft(text)` splits the draft into parts and embeds each unseen part lazily. It caches part vectors in memory only, with a bounded LRU.
4. `engine.dispose()` clears the model reference and part cache. The engine becomes unusable after dispose.
5. The prototype has no persisted embedding vectors. Transformers.js caches model weight files in its package cache; embedding vectors stay in the engine's memory.

Default hierarchical policy selected on calibration:

- `maxCachedPartVectors = 64`
- `alphaDetail = 0.3`
- `alphaTop = 0.25`
- `leafThreshold = 0.5`
- `fallbackThreshold = 0.8`
- `detailThreshold = 0.45`
- `topThreshold = 0.45`
- flat ablation leaf threshold: `0.45`
- trigger: `minWordDelta = 3`, `delayMs = 800`, `minInitialWords = 4`

The model has 18,865 parameters (about 75 KB at 32-bit float). The part cache holds at most 64 vectors (about 98 KB at 384 dimensions).

## Run

```sh
npm install --prefix prototype/draft-map --no-audit --no-fund
node prototype/draft-map/eval/run-eval.mjs
```

The evaluation harness trains the heads from `eval/fixtures/part-corpus.json`, selects the L2 value and gating policy on the calibration split, evaluates the held-out test split, runs the unchanged four-criterion gate, the stress and trigger suites and the flat ablation, then writes `eval/results/results.json`.

Open `prototype/draft-map/logic-demo.html` by double-click for the interactive trigger walkthrough.

## Dependency note

The real encoder needs `@huggingface/transformers`. The installed prototype dependency tree is about 508 MB including `onnxruntime-node` binaries for three platforms. The model cache is about 23 MB. This is reported as a measured complexity risk, not hidden from the four-criterion gate.

## Result

The evaluation gate fails. Quick score top-pair accuracy is 28.89% against the 95.56% baseline, and `part_drop` stress exceeds the 20 percent threshold at 28.57%.
See `docs/measurements/draft-map-shallow-heads-2026-12-22/results.md` for the experiment report and `eval/results/results.json` for all raw outputs.
