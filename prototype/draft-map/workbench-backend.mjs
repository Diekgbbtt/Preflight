// Local embedding + shallow-head backend for the live draft-map workbench.
// Reuses the branch's learned-tier engine and frozen model artifact. No network
// call is made after the local MiniLM model cache exists. No rule fallback runs
// in the workbench so every delivered map has per-part leaf evidence.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createEmbedder } from "./embedder.mjs";
import { createLearnedTierEngine } from "../learned-tier/engine.mjs";
import { LEAF_SPECS } from "../learned-tier/heads.mjs";
import { deserializeModel } from "../learned-tier/eval/train-labeller.mjs";

export const MODEL_ARTIFACT_PATH = fileURLToPath(new URL("../learned-tier/model/learned-tier-model.json", import.meta.url));
export const WORKBENCH_CONTRACT = "embedding-49-shallow-heads";

export function loadModelArtifact(path = MODEL_ARTIFACT_PATH) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Map each canonical attribute leaf to the draft parts that cleared its
 * calibrated threshold. Includes all 40 leaves so the workbench can show both
 * present and absent leaves in canonical rubric order.
 */
export function buildLeafEvidence(map, specs = LEAF_SPECS, policy = {}) {
  const parts = Array.isArray(map.parts) ? map.parts : [];
  const evidence = Array.isArray(map.evidence) ? map.evidence : [];
  const evidenceByKey = new Map();
  for (const item of evidence) {
    const list = evidenceByKey.get(item.key) ?? [];
    list.push(item);
    evidenceByKey.set(item.key, list);
  }
  return specs.map((spec) => {
    let best = null;
    for (const part of parts) {
      const leaf = part.leafScores?.[spec.key];
      if (!leaf) continue;
      if (!best || leaf.gatedProb > best.gatedProb) best = leaf;
    }
    const matched = (evidenceByKey.get(spec.key) ?? []).map((item) => {
      const part = parts.find((p) => p.id === item.partId);
      return {
        partId: item.partId,
        text: part?.text ?? null,
        start: item.span?.start ?? part?.start ?? null,
        end: item.span?.end ?? part?.end ?? null,
        rawProb: item.rawProb,
        gatedProb: item.gatedProb,
        threshold: item.threshold,
      };
    });
    const present = Boolean(map.labels?.[spec.detail]?.includes(spec.label));
    const evidenceBest = matched.reduce((top, item) => (!top || item.gatedProb > top.gatedProb ? item : top), null);
    const threshold = best?.threshold ?? evidenceBest?.threshold ?? policy.leafThresholds?.[spec.key] ?? policy.leafThreshold ?? null;
    return {
      key: spec.key,
      leaf: spec.label,
      detail: spec.detail,
      conditional: spec.conditional,
      probability: best?.gatedProb ?? evidenceBest?.gatedProb ?? null,
      rawProbability: best?.rawProb ?? evidenceBest?.rawProb ?? null,
      threshold,
      present,
      parts: matched,
    };
  });
}

/** Create the local workbench backend around the frozen embedding + 49-head model. */
export function createWorkbenchBackend({ modelPath = MODEL_ARTIFACT_PATH, artifact, embedder, policy = {}, specs = LEAF_SPECS } = {}) {
  const loadedArtifact = artifact ?? loadModelArtifact(modelPath);
  if (!loadedArtifact?.model) throw new Error("workbench model artifact has no model payload");
  const model = deserializeModel(loadedArtifact.model);
  const activeEmbedder = embedder ?? createEmbedder();
  const enginePolicy = {
    ...loadedArtifact.policy,
    ...policy,
    fallbackThreshold: 0,
    includeLeafScores: true,
  };
  const engine = createLearnedTierEngine({ embedder: activeEmbedder, model, policy: enginePolicy });
  const info = {
    ok: true,
    backend: "local-embedding-shallow-heads",
    modelId: activeEmbedder.modelId ?? "Xenova/all-MiniLM-L6-v2",
    modelDtype: activeEmbedder.dtype ?? "q8",
    embeddingDim: activeEmbedder.dimension ?? loadedArtifact.embeddingDim ?? 384,
    modelHash: loadedArtifact.modelHash ?? null,
    contract: WORKBENCH_CONTRACT,
    heads: model.headKeys.length,
    leafCount: model.leaves.length,
    leafThresholds: "calibrated-per-leaf",
    leafThresholdFallback: loadedArtifact.policy?.leafThreshold ?? null,
    fallbackThreshold: 0,
    lifecycle: "client-owned",
    rubricVersion: loadedArtifact.rubricVersion ?? null,
  };

  async function analyzeDraft(draftText) {
    const started = Date.now();
    const map = await engine.analyzeDraft(draftText);
    const latencyMs = Date.now() - started;
    const leafEvidence = buildLeafEvidence(map, specs, enginePolicy);
    const parts = Array.isArray(map.parts)
      ? map.parts.map(({ leafScores, ...part }) => part)
      : map.parts;
    return {
      ...map,
      parts,
      modelId: map.modelId ?? info.modelId,
      modelDtype: info.modelDtype,
      modelHash: map.modelHash ?? info.modelHash,
      leafEvidence,
      provider: { usage: null, latencyMs },
    };
  }

  async function bootstrap() {
    return engine.bootstrap();
  }

  function dispose() {
    engine.dispose();
    return activeEmbedder.dispose?.();
  }

  return {
    info,
    engine,
    embedder: activeEmbedder,
    artifact: loadedArtifact,
    model,
    policy: enginePolicy,
    bootstrap,
    analyzeDraft,
    dispose,
    stats: engine.stats,
  };
}
