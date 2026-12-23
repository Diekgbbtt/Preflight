// Local embedding adapter for the learned-tier prototype.
// Uses the real pretrained MiniLM encoder through Transformers.js. No network call
// is made after the model cache exists. Vectors live only in the engine memory.
import { pipeline } from "@huggingface/transformers";

export const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const MODEL_DTYPE = "q8";
export const EMBEDDING_DIM = 384;
export const RUNTIME_DEVICE = "cpu";

export function createEmbedder(options = {}) {
  const modelId = options.modelId ?? MODEL_ID;
  const dtype = options.dtype ?? MODEL_DTYPE;
  const device = options.device ?? RUNTIME_DEVICE;
  // One text per model call. Batched MiniLM inference pads to the longest row,
  // and the prototype's quantized runtime changes short-row vectors with padding.
  // Single-text calls keep training, calibration and inference vectors identical.
  const batchSize = 1;
  let extractorPromise = null;
  let disposed = false;
  const stats = { embedCalls: 0, textsEmbedded: 0, modelLoads: 0 };

  async function getExtractor() {
    if (disposed) throw new Error("embedder disposed");
    if (!extractorPromise) {
      stats.modelLoads++;
      extractorPromise = pipeline("feature-extraction", modelId, { dtype, device });
    }
    return extractorPromise;
  }

  async function embed(texts) {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    const extractor = await getExtractor();
    const out = [];
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize).map((t) => String(t));
      const result = await extractor(batch, { pooling: "mean", normalize: true });
      const dims = result.dims[1];
      const data = result.data;
      for (let row = 0; row < batch.length; row++) {
        out.push(Float32Array.from(data.slice(row * dims, (row + 1) * dims)));
      }
      stats.textsEmbedded += batch.length;
    }
    stats.embedCalls++;
    return out;
  }

  async function dispose() {
    disposed = true;
    const current = extractorPromise;
    extractorPromise = null;
    if (current) {
      try {
        const extractor = await current;
        if (typeof extractor?.dispose === "function") await extractor.dispose();
      } catch { /* best effort */ }
    }
  }

  return { modelId, dtype, device, dimension: EMBEDDING_DIM, embed, dispose, stats };
}
