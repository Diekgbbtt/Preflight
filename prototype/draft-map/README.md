# Draft-map shallow-head labeller prototype (throwaway)

This directory is a throwaway prototype for the shared neurosymbolic draft-map algorithm.
It is not production code and it is not wired into `core`, the extension or either review lane.

## Live draft evaluation workbench

The workbench shell comes from `feat/draft-map-workbench-backend`.
Its backend is replaced with the local embedding plus shallow-head implementation from this branch.

- `server.mjs`: zero-dependency local HTTP server with the workbench page, `GET /api/health` and stateless `POST /api/evaluate`.
- `workbench-backend.mjs`: wraps `../learned-tier/engine.mjs` and the frozen `../learned-tier/model/learned-tier-model.json` artifact.
  It runs local MiniLM q8 384-d embeddings and 49 shallow heads (3 top, 6 detail, 40 leaf) with calibrated per-leaf thresholds.
  Rule-tier fallback is disabled in the workbench so every delivered map carries per-part leaf evidence.
- `logic-demo.html`: live workbench page with the browser-owned lifecycle and the **Leaf Evidence** section.
  Leaf Evidence lists all 40 attribute leaves and maps each present leaf to the draft parts whose shallow head cleared its threshold, with part ids, spans and probabilities.
- `embedder.mjs`: single-text MiniLM adapter matching training and calibration vectors.

Run the live workbench:

```sh
npm install --prefix prototype/draft-map --no-audit --no-fund
node prototype/draft-map/server.mjs
```

Open `http://127.0.0.1:4317` in a browser.
The backend exposes `GET /api/health`, `GET /` or `/logic-demo.html`, and `POST /api/evaluate` with `{ "text": "..." }`.
Server shutdown disposes the engine and embedder.
Run `node prototype/draft-map/workbench.check.mjs` for a headless smoke check of the backend and Leaf Evidence response.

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
| `logic-demo.html` | Live workbench page with lifecycle controls, map summary and Leaf Evidence mapping attribute leaves to draft parts |
| `server.mjs` | Local HTTP workbench server: static page, health endpoint and stateless evaluate endpoint |
| `workbench-backend.mjs` | Embedding plus shallow-head workbench backend over the learned-tier engine and frozen model artifact |
| `eval/train-labeller.mjs` | Corpus loader, split manifest, leakage check, L2 selection, calibration policy search and test evaluation |
| `eval/fixtures/part-corpus.json` | Frozen 385-row part corpus: 220 train, 81 calibration, 84 test rows across ten synthetic domains |
| `eval/run-eval.mjs` | Deterministic mocked evaluation harness with hierarchical treatment and flat ablation |
| `eval/fixtures/` | Seeded study-kit drafts, gold annotations, baseline rule outputs, recorded QA baselines and calibration examples |
| `eval/results/results.json` | Raw evaluation output |

## Workbench backend contract

`POST /api/evaluate` returns the learned-tier map plus:

- `leafEvidence`: 40 canonical attribute leaves with `leaf`, `detail`, `conditional`, `probability`, `rawProbability`, `threshold`, `present` and `parts`.
- `parts`: draft parts with stable ids, exact spans, confidence, top/detail probabilities and fired leaves.
- `modelId`, `modelDtype`, `modelHash`, `labeller`, `provider.latencyMs` and `promptHash`.

Each `leafEvidence[].parts` entry names the matched `partId` and carries its text, start and end offsets, raw probability, gated probability and threshold.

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

The workbench is an inspection and evaluation UI only; it is not a production gate.
The earlier standalone shallow-head MVP gate failed: quick score top-pair accuracy is 28.89% against the 95.56% baseline, and `part_drop` stress exceeds the 20 percent threshold at 28.57%.
See `docs/measurements/draft-map-shallow-heads-2026-12-22/results.md` for the earlier experiment report and `eval/results/results.json` for its raw outputs.
The learned-tier implementation that powers the workbench is documented in `prototype/learned-tier/README.md`.
The workbench keeps the original ONNX encoder for historical reproduction.
Follow-up on 2026-12-28: the operator ratified the experiment as successful and promoted the thin dependency-free runtime into `core` and extension packaging under ADR 0010.
The extension binary does not include the prototype dependency tree.
