---
artifact: experiment-results
version: "1.0"
created: 2026-12-28
status: completed
---

# Experiment Results: thin self-contained learned-tier runtime and composition audit

Intermediary measurement artifacts: branch `feat/thin-learned-tier` at commit `60a98d6`, under `docs/measurements/learned-tier-thin-runtime-2026-12-28/` and `prototype/learned-tier/`.

## Summary

| Attribute | Value |
|-----------|-------|
| **Experiment ID** | learned-tier-thin-runtime-2026-12-28 |
| **Experiment Name** | Software composition audit, dependency elimination and thin runtime promotion for the embedding plus 49-head learned tier |
| **Status** | Completed; dependency compression passes; learned-tier runtime promoted into `core` and extension packaging |
| **Duration** | 2026-12-28 (single day) |
| **Scope** | Baseline dependency tree 508,386,786 bytes plus 23,685,047-byte model cache; new asset plus worker addition 16,164,237 bytes |
| **Owner** | Repository owner; orchestrator: implementation agent |
| **Design Doc** | ADR 0010, `docs/adr/0010-thin-self-contained-learned-tier-runtime.md` |
| **Raw data** | `docs/measurements/learned-tier-thin-runtime-2026-12-28/composition.json`, `parity.json`, `assets/learned-tier/manifest.json`, `core/test/learned.test.ts`, `extension/scripts/verify-learned-worker.mjs` |

## Objective

The operator ratified the learned-tier experiment as successful on 2026-12-28.
Promotion to development was conditional on compressing the learned-tier dependencies into a much thinner self-contained VS Code extension binary.
The extension must stay lightweight, must not require external dependencies, and must ship everything as one plugin.
This audit verifies the software composition, separates strictly required runtime material from disposable install weight, and replaces the heavy runtime with a thin alternative.

## Baseline composition

The baseline learned-tier package had one direct dependency, `@huggingface/transformers@4.3.2`.
Its installed dependency tree was 508,386,786 bytes across 41 top-level packages.
The cached model files added 23,685,047 bytes: `model_quantized.onnx` 22,972,370 bytes, `tokenizer.json` 711,661 bytes, `config.json` 650 bytes and `tokenizer_config.json` 366 bytes.
The combined baseline was 532,071,833 bytes.

### Baseline dependency groups

| Group | Bytes | MiB | Loaded on Node CPU path | Disposition |
|---|---:|---:|:---:|---|
| ONNX Runtime Node | 301,068,136 | 287.12 | Yes | Replaced by TypeScript forward pass |
| ONNX Runtime Web | 145,475,100 | 138.74 | No | Eliminated |
| ONNX Runtime common | 574,567 | 0.55 | Yes through ORT Node | Eliminated with ORT |
| Transformers.js package | 33,675,914 | 32.12 | Yes | Replaced by focused TypeScript runtime |
| Hugging Face tokenizer helper | 360,962 | 0.34 | Bundled into Transformers.js entry | Replaced by WordPiece code |
| Hugging Face Jinja chat templates | 424,046 | 0.40 | Bundled code, not used for embedding | Eliminated |
| Sharp and libvips image stack | 19,755,556 | 18.84 | Yes, eagerly at import | Eliminated |
| protobufjs ecosystem and dragged types | 5,897,567 | 5.62 | No on compact asset path | Eliminated |
| ONNX Runtime Web helpers | 479,181 | 0.46 | No | Eliminated |
| ONNX Runtime Node helpers | 651,531 | 0.62 | No on local asset path | Eliminated |
| Install metadata and bin links | 24,226 | 0.02 | No | Not shipped |

### Observed load and penalty facts

- `@huggingface/transformers` loads `onnxruntime-node` through `createRequire` and imports `sharp` at top level.
- A module trace showed Sharp loading its native binding and `@img/sharp-libvips-darwin-arm64` during text-only embedding setup.
- `onnxruntime-node` loads `onnxruntime_binding.node` and a platform `libonnxruntime` library; the package ships binaries for macOS, Linux and Windows.
- The smallest host-pruned ONNX Runtime Node slice on macOS arm64 is still about 44.9 MB for one native library and binding, and it is platform-specific.
- `onnxruntime-web` contributes 138.74 MiB of wasm and JavaScript artifacts to the install tree, but the Node CPU embedding path does not load that package.
- Transformers.js bundles Jinja chat template code and the ONNX Runtime Web WebGPU bundle inside its node entry.
- The Transformers.js node entry is 1.32 MB of JavaScript, or about 575 KB minified, for a path that needs one tokenizer and one encoder.
- The model cache is not committed and must be acquired separately unless an operator pre-populates it.

## Dependency discrimination

### Strictly required for runtime behavior

| Component | New size | Rationale |
|---|---:|---|
| MiniLM q8 weights and layer parameters | 15,827,430 B Brotli, 22,753,604 B raw | Required to reproduce the q8 model; contains 11.72 MB word embeddings, 10.62 MB encoder weights and 0.41 MB float parameters and scales |
| WordPiece vocabulary | 103,490 B Brotli, 231,508 B raw | Required for exact 30,522-token tokenization; only the vocabulary and fixed BERT rules are needed |
| 49-head weights, biases and policy | 110,987 B | Required for 18,865 float32 parameters (75,460 B), head layout, thresholds and calibrated policy |
| Runtime code | 120,999 B worker bundle | Tokenizer, BERT forward pass, part splitter, shallow-head scorer, engine and Node built-in glue |
| Asset manifest | 1,331 B | Not loaded at runtime; pins source and asset hashes for build verification |

### Eliminated packages and alternatives

| Package or group | Baseline bytes | Why not required | Replacement |
|---|---:|---|---|
| `onnxruntime-node` | 301,068,136 | Executes an ONNX graph; our graph is fixed and small; native binaries are multi-platform install weight | Pure TypeScript 6-layer BERT forward pass with quantized integer dot products |
| `onnxruntime-web` | 145,475,100 | Browser and WebGPU/wasm runtime; unused in the Node CPU path | Eliminated |
| `onnxruntime-common` | 574,567 | Session and Tensor interfaces for ORT only | Eliminated |
| `@huggingface/transformers` | 33,675,914 | Multi-task library with pipelines, image, audio, generation, chat templates and browser bundles | Focused `core/src/learned/` runtime |
| `sharp` and `@img/*` | 19,755,556 | Image decode and resize stack; loaded eagerly despite text-only use | Eliminated |
| protobufjs ecosystem and dragged types | 5,897,567 | Parses protobuf for ONNX model loading and web runtime; build-time exporter reads ONNX with Node built-ins | Eliminated from binary |
| `@huggingface/jinja` | 424,046 | Renders chat templates, not feature extraction | Eliminated |
| `@huggingface/tokenizers` | 360,962 | General tokenizer library; only BERT normalizer, pre-tokenizer and WordPiece apply | Self-contained tokenizer in `minilm.ts` |
| ONNX Runtime Web helpers | 479,181 | Flatbuffer, long, platform and guid helpers for web runtime | Eliminated |
| ONNX Runtime Node helpers | 651,531 | Zip, proxy, semver and matcher helpers for install and model download paths | Eliminated |

No baseline npm package is strictly required for inference after the runtime replacement.
The extension package adds zero runtime dependencies for the learned tier.

## New composition

| Item | Bytes | Notes |
|---|---:|---|
| `minilm-l6-v2-q8.bin.br` | 15,827,430 | Packed raw asset 22,753,604 B with header, transposed int8 matrices and float32 scales, biases and layer norms |
| `minilm-l6-v2-vocab.txt.br` | 103,490 | Raw vocabulary text 231,508 B |
| `shallow-heads.json` | 110,987 | Trimmed runtime artifact without corpus or training metadata |
| `manifest.json` | 1,331 | Asset and source hashes, sizes and compression record |
| `learned-worker.js` | 120,999 | Bundled worker from `core/src/learned/` and `extension/src/learned/worker.ts` |
| **Total addition** | **16,164,237** | **96.96% smaller than the 532,071,833 B baseline tree plus cache** |

The built extension `dist` directory is 21,833,838 bytes including the existing `extension.js` and bundled ripgrep binary.
The packaged VSIX is 17.3 MB with 15 files including the worker and all four learned-tier assets.
The extension `package.json` dependencies list is unchanged and contains no ML runtime packages.
The runtime uses only Node built-ins: `node:fs`, `node:path`, `node:worker_threads`, `node:zlib` and `node:crypto` through core prompt hashing.
The assets are committed and copied into `dist/learned-tier/` during the extension build.
The worker makes no network call after load and does not depend on a model cache outside the extension.
`scripts/export-learned-tier-assets.mjs` regenerates the assets from the source ONNX model, tokenizer and prototype model artifact.

## Runtime verification

| Check | Result |
|---|---|
| Tokenizer edge cases | 10/10 exact token ids including special tokens, accents, CJK, emoji, control characters and 512-token truncation |
| Reference embedding cases | 6/6 within the int8 rounding envelope; exact cases match under 1e-6; long cases stay above 0.995 cosine |
| Workbench sample map | Exact labels, tops and score against the ONNX reference map on the 5-part sample |
| Held-out test split labels | 1,613 of 1,624 exact leaf sets (99.32%); 11 boundary flips with 4 false positives and 8 false negatives across 2,951 predicted leaf labels |
| Held-out test split quality | Thin leaf micro F1 83.75% against 83.73% for the ONNX reference; mean cosine 0.99953; worst vectors differ by 0.0133 in 1 - cosine |
| Worker smoke check | `verify-learned-worker.mjs` passes during `npm run build` with model hash `b1cb5eb0d71cf4afe709f344b3cf743e6c7644301bf9e1cc3384054f81a426d3` |
| Cache and dispose | Repeated draft hits the part cache; dispose clears retained vectors and model parameters; disposed engine rejects calls |
| External dependencies | None added to extension `package.json`; worker bundle references Node built-ins only |

## Performance

| Workload | Thin TypeScript runtime | Native ONNX reference |
|---|---:|---:|
| 4-token text | 42 ms | 14 ms first call, 2 to 3 ms warm |
| 14-token text | 99 ms | 2.5 ms warm |
| 19-token text | 195 ms | 2.4 ms warm |
| 110-token text | 1,182 ms | not measured in same run |
| 5-part workbench draft | 864 ms | 389 ms including lazy load |
| First worker request | 246 ms including worker spawn, Brotli decode and model load | model load via Transformers.js cache |

The pure TypeScript runtime trades speed for a dependency-free cross-platform binary.
The worker keeps inference off the extension host event loop.
The engine caches up to 64 part vectors in memory and reuses them across drafts.

## Known limitations

- The BERT forward pass uses float32 rounding boundaries from the ONNX graph, but integer activation quantization can flip a rounding boundary on rare inputs.
- On the full held-out test split, 11 of 1,624 leaf sets (0.68%) differ from the ONNX reference; the micro F1 is unchanged within 0.03 percentage points.
- The held-out and workbench checks measure label agreement, not bit-exact vector identity.
- The worker runs single-threaded and evaluates unseen parts sequentially.
- The prototype directory on the experiment branch still carries the old ONNX dependency tree for historical reproduction; it is not part of the extension package.
- The 49-head artifact stores float32 weights as base64 JSON; the 25 KB encoding overhead is negligible against the 15.8 MB model asset.

## Recommendation

### Decision: Promote with the thin runtime

The dependency compression condition passes with a 96.96% size reduction and zero external runtime dependencies.
Promote the learned-tier runtime into `core` and extension packaging under ADR 0010.
Keep the deterministic rule tier as the local warning and reference path; it does not back up the quick score when the learned worker fails.
Revisit worker parallelism or a native-free wasm kernel only if real extension host traces show unacceptable latency.
