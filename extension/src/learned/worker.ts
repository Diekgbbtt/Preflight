// Local learned-tier worker. Loads the self-contained MiniLM and shallow-heads
// assets lazily from the extension's dist directory; no network call is made.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { brotliDecompressSync } from "node:zlib";
import {
  buildLeafEvidence,
  createLearnedDraftLabeller,
  createMinilmTokenizer,
  loadMinilmModel,
  MINILM_DTYPE,
  MINILM_MODEL_ID,
  MinilmEncoder,
  parseShallowHeadsArtifact,
  type LearnedEngineStats,
} from "@prompt-preflight/core";
import type { LearnedQuickMap } from "./types";

interface WorkerInit {
  assetDir: string;
}

interface AnalyzeMessage {
  id: number;
  type: "analyze";
  text: string;
}

interface StatsMessage {
  id: number;
  type: "stats";
}

interface DisposeMessage {
  id: number;
  type: "dispose";
}

type IncomingMessage = AnalyzeMessage | StatsMessage | DisposeMessage;

if (!parentPort) throw new Error("learned-tier worker requires parentPort");
const port = parentPort;
const { assetDir } = workerData as WorkerInit;

interface RuntimeState {
  labeller: ReturnType<typeof createLearnedDraftLabeller>;
  modelHash: string;
}

let runtime: RuntimeState | null = null;

function getRuntime(): RuntimeState {
  if (runtime) return runtime;
  const modelBytes = brotliDecompressSync(readFileSync(join(assetDir, "minilm-l6-v2-q8.bin.br")));
  const vocabText = brotliDecompressSync(readFileSync(join(assetDir, "minilm-l6-v2-vocab.txt.br"))).toString("utf8");
  const model = loadMinilmModel(modelBytes);
  const tokenizer = createMinilmTokenizer(vocabText);
  const encoder = new MinilmEncoder(model);
  const artifactText = readFileSync(join(assetDir, "shallow-heads.json"), "utf8");
  const { artifact } = parseShallowHeadsArtifact(artifactText);
  const labeller = createLearnedDraftLabeller({
    encoder,
    tokenizer,
    artifact,
    engine: { includeLeafScores: true },
  });
  runtime = { labeller, modelHash: artifact.modelHash };
  return runtime;
}

port.on("message", (message: IncomingMessage) => {
  try {
    if (message.type === "analyze") {
      const state = getRuntime();
      const started = Date.now();
      const rawMap = state.labeller.analyzeDraft(message.text);
      const latencyMs = Date.now() - started;
      const leafEvidence = buildLeafEvidence(rawMap, state.labeller.policy);
      const parts = rawMap.parts.map(({ leafScores: _ignored, ...part }) => part);
      const map: LearnedQuickMap = {
        ...rawMap,
        parts,
        leafEvidence,
        modelId: MINILM_MODEL_ID,
        modelDtype: MINILM_DTYPE,
        modelHash: state.modelHash,
        provider: { usage: null, latencyMs },
      };
      port.postMessage({ id: message.id, ok: true, map });
      return;
    }
    if (message.type === "stats") {
      const stats: Partial<LearnedEngineStats> | null = runtime ? runtime.labeller.stats() : null;
      port.postMessage({ id: message.id, ok: true, stats });
      return;
    }
    if (message.type === "dispose") {
      runtime?.labeller.dispose();
      runtime = null;
      port.postMessage({ id: message.id, ok: true });
      port.close();
      return;
    }
    port.postMessage({ id: (message as { id?: number }).id ?? 0, ok: false, error: "unknown worker message" });
  } catch (error) {
    port.postMessage({
      id: (message as { id?: number }).id ?? 0,
      ok: false,
      error: String((error as Error)?.message ?? error),
    });
  }
});
