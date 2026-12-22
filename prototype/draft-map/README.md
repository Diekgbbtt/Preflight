# Draft-map MVP prototype (throwaway)

This directory is a throwaway prototype for the shared neurosymbolic draft-map algorithm. It is not production code and it is not wired into `core`, the extension or either review lane.

## Prototype question

Does a small shared draft-map pipeline improve quick suggestions, quick score accuracy, deep-review questions and improved-prompt specificity enough to justify its complexity and risks?

The prototype measures:

- real pretrained embedding behaviour for leaf prototypes and draft parts;
- the minimum-word-delta plus fixed-delay trigger state model;
- error propagation through symbolic missing-leaf ranking;
- in-memory vector lifecycle tied to the owning process.

## Files

| File | Purpose |
|---|---|
| `draft-map.mjs` | Pure orchestration: rubric snapshot loading, bootstrap leaf encoding, lazy part embedding, detail discrimination, leaf assessment, symbolic missing-leaf ranking and deterministic label perturbation |
| `embedder.mjs` | Real local encoder adapter over `@huggingface/transformers` and `Xenova/all-MiniLM-L6-v2` (q8, 384 dimensions) |
| `trigger.mjs` | Pure trigger state machine: word delta, delay, coalescing, stale discard and dispose |
| `rubric-snapshot.json` | Generated from `core/src/rubric.ts`; leaf labels, conditional flags, synonyms, definitions and bands |
| `logic-demo.html` | Single double-clickable logic prototype: free play, state display, guided trigger walkthroughs and frozen real-encoder draft maps |
| `eval/run-eval.mjs` | Deterministic mocked evaluation harness |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, recorded QA baselines and calibration examples |
| `eval/results/results.json` | Raw evaluation output |

## Lifecycle and memory

1. `createEmbedder()` creates the encoder adapter.
2. `engine.bootstrap()` greedily encodes every leaf attribute once. Each of the 40 leaf attributes has two prototype texts: a short label-and-synonym description and the collected definition. That is 80 prototype vectors. Seven detail prototypes are encoded in the same bootstrap call.
3. `engine.analyzeDraft(text)` splits the draft into parts and embeds each unseen part lazily. It caches part vectors in memory only, with a bounded LRU.
4. `engine.dispose()` clears the leaf prototypes, detail prototypes, part cache and delivered vectors. The engine becomes unusable after dispose.
5. The prototype has no persisted embedding vectors. Transformers.js caches model weight files in its package cache; embedding vectors stay in the engine's memory.

Default policy in this run:

- `minCategorySimilarity = 0.02`
- `leafPresentThreshold = 0.15`
- `maxCachedPartVectors = 64`
- trigger: `minWordDelta = 3`, `delayMs = 800`, `minInitialWords = 4`

The thresholds were set after inspecting the encoder similarity scale on the product's own `QUICK_SYSTEM` examples. The calibration result is recorded in the evaluation output and remains weak.

## Run

```sh
npm install --prefix prototype/draft-map --no-audit --no-fund
node prototype/draft-map/eval/run-eval.mjs
```

Open `prototype/draft-map/logic-demo.html` by double-click for the interactive trigger and draft-map walkthrough.

## Dependency note

The real encoder needs `@huggingface/transformers`. The installed prototype dependency tree is about 508 MB including `onnxruntime-node` binaries for three platforms. The model file is about 23 MB. This is reported as a measured complexity risk, not hidden from the four-criterion gate.

## Result

The evaluation gate fails. See `docs/measurements/draft-map-mvp-2026-12-22/results.md` for the experiment report and `eval/results/results.json` for all raw outputs.
