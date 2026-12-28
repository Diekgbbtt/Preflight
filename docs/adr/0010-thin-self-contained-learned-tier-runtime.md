# The learned tier keeps its weights and drops its runtime dependencies

Status: accepted (2026-12-28, measurement learned-tier-thin-runtime-2026-12-28)

The operator ratified the learned-tier experiment as successful on 2026-12-28.
Production promotion was conditional on compressing the learned-tier dependencies into a thin self-contained VS Code extension binary.
This delivery replaces the ONNX Runtime and Transformers.js dependency stack with a pure TypeScript runtime and compact pinned assets.
The dependency compression passes, so the learned-tier runtime is promoted into `core` and the extension package.
The deterministic rule tier remains the local warning and reference path.
It does not back up the quick score when the learned worker fails.

## Decisions worked out

1. **Ratification and promotion gate:** the operator ratified the v4-trained embedding plus 49 shallow-head experiment as successful.
   The promotion condition was a much thinner binary with no external runtime dependency.
   The condition passes, so the learned-tier runtime is promoted into product source and extension packaging.
   This decision supersedes the production-activation rejection in ADR 0008 and ADR 0009 for development promotion.
   The deterministic rule tier stays available as the local warning and reference path.
   The extension does not fall back to it when the learned tier fails.
2. **Strict dependency audit:** the baseline learned-tier tree is 508,386,786 bytes plus a 23,685,047-byte model cache.
   The audit traced which packages load on the Node CPU path and which are install weight only.
   `sharp` loads its native binding and libvips at module import for text-only embedding.
   `onnxruntime-node` loads a native binding and platform dylib for ONNX execution.
   `onnxruntime-web` adds 138.74 MiB of wasm artifacts that the Node CPU path does not load.
   Transformers.js also bundles Jinja chat templates and the WebGPU bundle inside its node entry.
   The full audit is in `docs/measurements/learned-tier-thin-runtime-2026-12-28/results.md`.
3. **Strictly required components:** behavior requires only the MiniLM q8 weights, the WordPiece vocabulary, the 49-head weights and policy, and the encoder and scorer code.
   None of the 41 baseline npm packages is strictly required at runtime.
   The weights and vocabulary are data, not runtime dependencies.
   The model keeps its source MiniLM q8 weight values, so the model hash and behavior stay intact.
4. **Thin runtime:** `core/src/learned/` implements the BERT WordPiece tokenizer, q8 BERT forward pass, part splitter, 49-head scorer and draft labeller in pure TypeScript.
   `assets/learned-tier/` contains the packed MiniLM asset, the vocabulary and the trimmed shallow-heads artifact.
   The built worker is 120,999 bytes and uses only Node built-ins (`fs`, `path`, `worker_threads`, `zlib` and `crypto` through core hashing).
   The extension package adds no npm dependency for the learned tier.
5. **Asset compression:** the packed MiniLM asset is 22,753,604 bytes raw and 15,827,430 bytes with Brotli.
   The vocabulary is 231,508 bytes raw and 103,490 bytes with Brotli.
   The trimmed shallow-heads artifact is 110,987 bytes, including 75,460 bytes of float32 weights and biases.
   The 16,043,238-byte asset directory plus the built worker is a 16,164,237-byte addition.
   This is 96.96% smaller than the 532,071,833-byte baseline tree plus cache.
   The manifest pins every asset hash and the source model hashes.
6. **Self-contained packaging:** `extension/scripts/copy-learned-assets.mjs` copies the assets into `extension/dist/learned-tier/`.
   The extension build bundles `src/learned/worker.ts` to `dist/learned-worker.js` and verifies it with `verify-learned-worker.mjs`.
   The worker loads assets from the extension directory only, with no network call and no model cache acquisition.
   The runtime is wired into extension activation through `LearnedTierClient` with lazy worker spawn and dispose on deactivation.
7. **Parity and lifecycle:** the tokenizer matches the reference token ids for all edge fixtures.
   The JS forward pass matches reference vectors within the int8 rounding envelope and preserves held-out predictions in the frozen corpus check.
   The draft labeller reproduces the ratified workbench map labels, tops and score on the 5-part sample.
   The part cache is bounded in memory and clears on dispose.
   The runtime runs in a Node worker thread, so embedding work stays off the extension host event loop.
8. **Performance tradeoff:** pure TypeScript inference is slower than native ONNX Runtime on CPU.
   Short 14-token parts take about 99 ms and the 110-token fixture takes about 1.2 s on the measurement machine.
   The worker, debounce and bounded vector cache limit the user-visible impact.
   This tradeoff is accepted for a dependency-free cross-platform extension binary.
9. **Prototype scope:** the original ONNX evaluation harness lives on branch `feat/thin-learned-tier` at commit `60a98d6` under `prototype/learned-tier/`.
   That prototype is not part of this branch.
   Its 508 MB dependency tree is not shipped in the extension package.
   All production learned-tier code, assets and build checks live in `core/`, `assets/learned-tier/` and `extension/`.

## Consequences

- `core/src/learned/minilm.ts` provides the tokenizer and MiniLM q8 forward pass with zero external dependencies.
- `core/src/learned/shallow-heads.ts` provides the 49-head layout, artifact validation and scoring.
- `core/src/learned/engine.ts` provides the synchronous draft labeller and bounded part cache.
- `extension/src/learned/worker.ts` and `client.ts` provide the local worker lifecycle and extension API.
- `assets/learned-tier/` holds the pinned runtime assets and manifest.
- `scripts/export-learned-tier-assets.mjs` regenerates the assets from the source ONNX model, tokenizer and prototype model artifact.
- `extension/package.json` keeps the learned tier out of `dependencies`; `npm run build` copies and verifies the assets.
- The operator decision is recorded; the learned tier is promoted to development under the thin self-contained runtime.
- [DESIGN.md](../DESIGN.md) records the source formulas, algorithms, training and data contracts.
- A learned-tier failure clears the quick score; the panel shows `Quick score · Unavailable` and does not call the rule tier.
