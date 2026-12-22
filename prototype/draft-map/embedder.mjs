// Throwaway MVP embedding adapter. Real pretrained encoder, confined to the prototype.
// Model weights live in the Transformers.js model cache (node_modules); this file holds no
// embedding vectors. All vectors live in the draft-map engine's in-memory lifecycle.
import { pipeline } from "@huggingface/transformers";

export const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const MODEL_DTYPE = "q8";
export const EMBEDDING_DIM = 384;

export function createEmbedder(options = {}) {
  const modelId = options.modelId ?? MODEL_ID;
  const dtype = options.dtype ?? MODEL_DTYPE;
  let extractorPromise = null;
  let disposed = false;
  const stats = { embedCalls: 0, textsEmbedded: 0, modelLoads: 0 };

  async function getExtractor() {
    if (disposed) throw new Error("embedder disposed");
    if (!extractorPromise) {
      stats.modelLoads++;
      extractorPromise = pipeline("feature-extraction", modelId, { dtype });
    }
    return extractorPromise;
  }

  async function embed(texts) {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    const extractor = await getExtractor();
    const batchSize = 16;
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
    extractorPromise = null;
  }

  return { modelId, dtype, dimension: EMBEDDING_DIM, embed, dispose, stats };
}
