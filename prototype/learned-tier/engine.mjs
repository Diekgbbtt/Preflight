// Learned-tier draft-map engine: deterministic part splitter -> local embedding ->
// 49 shallow heads -> calibrated leaf decisions -> the same layered state as the
// rule-tier prototype. No production wiring; model weights and vectors stay in memory.
import { splitDraftParts, partContentHash } from "../shared/parts.mjs";
import { analyzeLayered, perturbRuleState } from "../rule-tier/rule-tier.mjs";
import { detectLeaves } from "../rule-tier/detectors.mjs";
import { lexiconMatches, shadowNote } from "../rule-tier/lexicon.mjs";
import {
  RUBRIC_VERSION, LABEL_KEYS, DETAIL_KEYS, promptHash, countLeaves, deriveDetails,
  deriveTops, weightedTotal, levelForScore, rankMissingLeaves, emptyLabels, canonicalLeafLabel,
} from "../rule-tier/rubric.mjs";
import {
  DEFAULT_HEAD_POLICY, LEAF_SPECS, LEAF_SPEC_BY_LABEL, HEAD_COUNT,
  augmentFeatureVector, scorePartWithFeatures, scorePartFlatWithFeatures, partConfidence,
} from "./heads.mjs";

export const DEFAULT_ENGINE_POLICY = {
  maxCachedPartVectors: 64,
  includeLeafScores: false,
  ...DEFAULT_HEAD_POLICY,
};

function buildLexiconState(text, labels, matches) {
  const notes = [];
  const seen = new Set();
  const details = [];
  for (const m of matches) {
    const shadow = m.detail && m.leaf ? canonicalLeafLabel(m.leaf) : null;
    const detail = m.detail ?? shadow?.detail ?? null;
    const leaf = m.leaf ?? shadow?.label ?? null;
    const detected = !!(detail && leaf && labels[detail]?.includes(leaf));
    details.push({
      shadows: m.shadows, detail, leaf, phrase: m.entry.phrase, matched: m.range.text,
      range: { start: m.range.start, end: m.range.end }, absentWhenMatched: m.absentWhenMatched, detected,
    });
    if (detected || !detail || !leaf) continue;
    const base = shadowNote(m.shadows, m.range.text);
    if (!base) continue;
    if (seen.has(base.message)) continue;
    seen.add(base.message);
    notes.push({
      ...base, shadows: m.shadows, detail, leaf, phrase: m.entry.phrase,
      matched: m.range.text, range: { start: m.range.start, end: m.range.end },
    });
  }
  return { details, notes };
}

/**
 * Create one in-memory learned-tier engine. The model may be omitted to run in
 * fallback-only mode when weights cannot be loaded. `fallback` is the deterministic
 * rule-tier analyzer used when confidence is below the calibrated threshold or the
 * encoder/model fails.
 */
export function createLearnedTierEngine({
  embedder, model = null, fallback = analyzeLayered, policy = {}, mode = "hierarchical",
} = {}) {
  if (!embedder) throw new Error("createLearnedTierEngine needs an embedder");
  const cfg = { ...DEFAULT_ENGINE_POLICY, ...policy };
  const featureMode = model?.featureMode ?? (cfg.featureMode ?? "embedding");
  const expectedDim = 384 + (featureMode === "embedding+rule" ? LEAF_SPECS.length : 0);
  if (model) {
    if (model.headKeys?.length !== HEAD_COUNT) throw new Error(`model has ${model.headKeys?.length ?? 0} heads, expected ${HEAD_COUNT}`);
    if (model.leaves?.length !== LEAF_SPECS.length) throw new Error("model leaves do not match the rubric snapshot");
    const labels = new Set(model.leaves.map((l) => l.label));
    if (!LEAF_SPECS.every((l) => labels.has(l.label))) throw new Error("model leaves do not match the rubric snapshot");
    if (model.dimension !== expectedDim) throw new Error(`model dimension ${model.dimension} does not match feature mode ${featureMode}`);
  }
  const scorePart = mode === "flat" ? scorePartFlatWithFeatures : scorePartWithFeatures;
  const partCache = new Map(); // content hash -> vector; bounded LRU, memory only
  let activeModel = model;
  let bootstrapped = false;
  const modelParameters = activeModel ? activeModel.weights.length + activeModel.biases.length : 0;
  const stats = {
    bootstrapped: false,
    modelLoaded: !!activeModel,
    modelHeads: activeModel?.headKeys?.length ?? 0,
    modelParameters,
    featureMode,
    partCacheHits: 0,
    partCacheMisses: 0,
    partEmbeddingsCreated: 0,
    partCacheEvictions: 0,
    draftRuns: 0,
    partsScored: 0,
    leafFires: 0,
    fallbacks: 0,
    fallbackReasons: {},
    embedErrors: 0,
    disposed: false,
  };

  async function bootstrap() {
    if (stats.disposed) throw new Error("learned-tier engine disposed");
    if (bootstrapped) return { modelLoaded: !!activeModel, heads: stats.modelHeads, parameters: modelParameters };
    bootstrapped = true;
    stats.bootstrapped = true;
    if (!activeModel) return { modelLoaded: false, fallbackOnly: true, heads: 0, parameters: 0 };
    return { modelLoaded: true, heads: stats.modelHeads, parameters: modelParameters };
  }

  function readFallback(text) {
    return typeof fallback === "function" ? fallback(text) : fallback.analyzeLayered(text);
  }

  function fallbackResult(text, reason, extra = {}) {
    stats.fallbacks++;
    stats.fallbackReasons[reason] = (stats.fallbackReasons[reason] ?? 0) + 1;
    const base = readFallback(text);
    return {
      ...base,
      labeller: "rule-tier-fallback",
      fallbackUsed: true,
      fallbackReason: reason,
      provenance: {
        labeller: "rule-tier-fallback",
        mode,
        featureMode,
        fallback: true,
        reason,
        modelConfidence: extra.modelConfidence ?? null,
        modelLoaded: !!activeModel,
      },
      modelConfidence: extra.modelConfidence ?? null,
      modelDiagnostics: extra.modelDiagnostics ?? null,
      parts: extra.parts ?? null,
    };
  }

  function getCachedPart(part) {
    const key = `${partContentHash(part.text)}:${part.text.length}`;
    if (partCache.has(key)) {
      stats.partCacheHits++;
      const value = partCache.get(key);
      partCache.delete(key);
      partCache.set(key, value);
      return { key, vector: value, hit: true };
    }
    stats.partCacheMisses++;
    return { key, vector: null, hit: false };
  }

  function storeCache(key, vector) {
    partCache.set(key, vector);
    stats.partEmbeddingsCreated++;
    while (partCache.size > cfg.maxCachedPartVectors) {
      const oldest = partCache.keys().next().value;
      partCache.delete(oldest);
      stats.partCacheEvictions++;
    }
  }

  async function analyzeDraft(draftText) {
    if (stats.disposed) throw new Error("learned-tier engine disposed");
    if (!bootstrapped) await bootstrap();
    stats.draftRuns++;
    const text = String(draftText ?? "");
    if (!activeModel) return fallbackResult(text, "model-unavailable");
    const rawParts = splitDraftParts(text);
    const parts = [];
    const labels = emptyLabels();
    const evidence = [];
    const signalCounts = {};

    // Resolve cache and batch any unseen part texts through the encoder once per draft.
    const looked = rawParts.map((part) => ({ part, cache: getCachedPart(part) }));
    const missingTexts = new Map();
    for (const item of looked) {
      if (!item.cache.hit && !missingTexts.has(item.part.text)) missingTexts.set(item.part.text, item.cache.key);
    }
    if (missingTexts.size > 0) {
      try {
        const vectors = await embedder.embed([...missingTexts.keys()]);
        let i = 0;
        for (const [partText, key] of missingTexts.entries()) {
          const vector = vectors[i++];
          if (!vector || vector.length !== expectedDim - (featureMode === "embedding+rule" ? LEAF_SPECS.length : 0)) {
            throw new Error(`encoder returned ${vector?.length ?? 0} dims`);
          }
          storeCache(key, vector);
        }
      } catch (error) {
        stats.embedErrors++;
        return fallbackResult(text, "embedder-error", { modelConfidence: 0, modelDiagnostics: { error: String(error?.message ?? error) } });
      }
    }

    for (const item of looked) {
      const { part, cache } = item;
      const vector = cache.hit ? cache.vector : partCache.get(cache.key);
      if (!vector) return fallbackResult(text, "embedder-error", { modelConfidence: 0 });
      const ruleLabels = featureMode === "embedding+rule"
        ? [...new Set(Object.values(detectLeaves(part.text).labels).flat())]
        : [];
      const features = augmentFeatureVector(vector, ruleLabels, featureMode);
      let scored;
      try {
        scored = scorePart(activeModel, features, cfg);
      } catch (error) {
        return fallbackResult(text, "scoring-error", { modelConfidence: 0, modelDiagnostics: { error: String(error?.message ?? error) } });
      }
      stats.partsScored++;
      const conf = partConfidence(scored, cfg.confidenceMode ?? "min-fired");
      for (const hit of scored.fired) {
        if (!labels[hit.detail].includes(hit.label)) labels[hit.detail].push(hit.label);
        evidence.push({
          detail: hit.detail, label: hit.label, key: hit.key,
          partId: part.id, span: { start: part.start, end: part.end },
          signal: "learned-head",
          rawProb: Number(hit.rawProb.toFixed(4)),
          gatedProb: Number(hit.gatedProb.toFixed(4)),
          threshold: hit.threshold,
        });
        stats.leafFires++;
        signalCounts["learned-head"] = (signalCounts["learned-head"] ?? 0) + 1;
      }
      const fired = scored.fired.map((hit) => ({
        key: hit.key, detail: hit.detail, label: hit.label, conditional: hit.conditional,
        rawProb: Number(hit.rawProb.toFixed(4)), gatedProb: Number(hit.gatedProb.toFixed(4)), threshold: hit.threshold,
      }));
      const leafScores = cfg.includeLeafScores
        ? Object.fromEntries(Object.entries(scored.leaves).map(([key, leaf]) => [key, {
            key, detail: leaf.detail, label: leaf.label, conditional: leaf.conditional,
            rawProb: Number(leaf.rawProb.toFixed(4)), gatedProb: Number(leaf.gatedProb.toFixed(4)),
            threshold: leaf.threshold, present: leaf.present,
          }]))
        : null;
      parts.push({
        id: part.id, text: part.text, start: part.start, end: part.end,
        confidence: conf.confidence, maxLeafProb: conf.maxProb, firedCount: conf.firedCount,
        topProb: Object.fromEntries(Object.entries(scored.topProb).map(([k, v]) => [k, Number(v.toFixed(4))])),
        detailProb: Object.fromEntries(Object.entries(scored.detailProb).map(([k, v]) => [k, Number(v.toFixed(4))])),
        firedLeaves: fired,
        ...(leafScores ? { leafScores } : {}),
      });
    }

    const modelConfidence = parts.length ? Math.min(...parts.map((p) => p.confidence)) : 0;
    const counts = countLeaves(labels);
    const details = deriveDetails(labels);
    const tops = deriveTops(labels);
    const score = weightedTotal(tops);
    const assessedBuckets = LABEL_KEYS;
    const missing = rankMissingLeaves({ labels, details, tops, assessedBuckets });
    const lexicon = buildLexiconState(text, labels, lexiconMatches(text));

    if (cfg.fallbackThreshold > 0 && modelConfidence < cfg.fallbackThreshold) {
      const diagnostics = {
        modelLabels: labels,
        modelTops: tops,
        modelScore: score,
        modelMissingTop3: missing.slice(0, 3).map((m) => ({ detail: m.detail, leaf: m.leaf })),
        modelConfidence: Number(modelConfidence.toFixed(4)),
        parts: parts.map((p) => ({
          id: p.id, text: p.text, start: p.start, end: p.end, confidence: p.confidence, firedLeaves: p.firedLeaves,
        })),
      };
      return fallbackResult(text, "low-confidence", {
        modelConfidence: Number(modelConfidence.toFixed(4)),
        modelDiagnostics: diagnostics,
        parts,
      });
    }

    return {
      promptHash: promptHash(text),
      rubricVersion: RUBRIC_VERSION,
      labeller: "learned-shallow-heads",
      featureMode,
      modelHash: activeModel.modelHash ?? null,
      labellerMode: mode,
      fallbackUsed: false,
      fallbackReason: null,
      provenance: {
        labeller: "learned-shallow-heads",
        mode,
        featureMode,
        fallback: false,
        reason: null,
        modelConfidence: Number(modelConfidence.toFixed(4)),
        modelLoaded: true,
      },
      parts,
      labels,
      evidence,
      leafCounts: counts.details,
      details,
      proofKinds: counts.proofKinds,
      tops,
      score,
      level: levelForScore(score),
      assessedBuckets,
      missing,
      unknownLeaves: counts.unknown,
      modelConfidence: Number(modelConfidence.toFixed(4)),
      lexicon: {
        matches: lexicon.details,
        notes: lexicon.notes,
        suppressed: lexicon.details.filter((d) => d.detected).length,
      },
      lexiconNotes: lexicon.notes,
      findings: lexicon.notes,
      signals: {
        leafEvidenceCount: evidence.length,
        bySignal: signalCounts,
        leafFires: evidence.length,
        lexiconMatches: lexicon.details.length,
      },
      guards: { hasSecret: false, skipped: false, trivial: false, question: false, secretMatches: [], riskMatches: 0, placeholderCount: 0 },
      hardBlock: false,
      shouldClarify: false,
    };
  }

  function dispose() {
    stats.disposed = true;
    activeModel = null;
    partCache.clear();
  }

  function snapshotStats() {
    return {
      ...stats,
      fallbackReasons: { ...stats.fallbackReasons },
      retainedModelParameters: activeModel ? modelParameters : 0,
      retainedPartVectors: partCache.size,
      modelLoadedNow: !!activeModel,
    };
  }

  return {
    bootstrap,
    analyzeDraft,
    dispose,
    stats: snapshotStats,
    policy: cfg,
    mode,
    featureMode,
  };
}

export function perturbLearnedState(map, mode, seed) {
  return perturbRuleState(map, mode, seed);
}

export { RUBRIC_VERSION, DETAIL_KEYS, LABEL_KEYS };
