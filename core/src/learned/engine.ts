// Self-contained learned-tier draft labeller: split -> local embedding ->
// 49 shallow heads -> calibrated leaf labels. Pure TypeScript and synchronous;
// callers that run it on a UI thread should place it in a worker.
import { hashPrompt, RUBRIC_VERSION, levelForScore } from "../schema";
import { countLeaves, deriveTops, weightedTotal } from "../rubric";
import type { Level, RubricDetail, RubricDetailDimensions, RubricLabels, RubricTop, RubricTopDimensions } from "../types";
import {
  DETAIL_KEYS,
  LABEL_KEYS,
  LEAF_SPECS,
  LEAF_SPEC_BY_KEY,
  minFiredConfidence,
  scoreShallowHeads,
  type FiredLeaf,
  type LabelBucket,
  type ScoredLeaf,
  type ShallowHeadScore,
  type ShallowHeadsArtifact,
  type ShallowHeadsModel,
  type ShallowHeadsPolicy,
} from "./shallow-heads";
import { MinilmEncoder, type MinilmTokenizer } from "./minilm";
import { partContentHash, splitDraftParts } from "./parts";

export const DEFAULT_MAX_CACHED_PART_VECTORS = 64;
const TOP_WEIGHTS: Record<RubricTop, number> = { context: 25, changeReq: 50, successCriterions: 25 };

export interface LearnedPart {
  id: string;
  text: string;
  start: number;
  end: number;
  confidence: number;
  maxLeafProb: number;
  firedCount: number;
  topProb: Record<string, number>;
  detailProb: Record<string, number>;
  firedLeaves: FiredLeaf[];
  leafScores?: Record<string, ScoredLeaf>;
}

export interface LearnedEvidence {
  detail: LabelBucket;
  label: string;
  key: string;
  partId: string;
  span: { start: number; end: number };
  signal: "learned-head";
  rawProb: number;
  gatedProb: number;
  threshold: number;
}

export interface RankedMissingLeaf {
  rank: number;
  detail: LabelBucket;
  leaf: string;
  top: RubricTop;
  topScore: number;
  topWeight: number;
  detailScore: number;
  normalizedTop: number;
  weakness: number;
  order: number;
}

export interface LearnedDraftMap {
  promptHash: string;
  rubricVersion: string;
  labeller: "learned-shallow-heads";
  featureMode: "embedding";
  modelHash: string | null;
  fallbackUsed: false;
  fallbackReason: null;
  parts: LearnedPart[];
  labels: RubricLabels;
  evidence: LearnedEvidence[];
  leafCounts: RubricDetailDimensions;
  details: RubricDetailDimensions & { context: number };
  proofKinds: string[];
  tops: RubricTopDimensions;
  score: number;
  level: Level;
  assessedBuckets: ReadonlyArray<string>;
  missing: RankedMissingLeaf[];
  modelConfidence: number;
  signals: { leafEvidenceCount: number; bySignal: Record<string, number> };
}

export interface LearnedEngineOptions {
  maxCachedPartVectors?: number;
  includeLeafScores?: boolean;
}

export interface LearnedEngineStats {
  partCacheHits: number;
  partCacheMisses: number;
  partEmbeddingsCreated: number;
  partCacheEvictions: number;
  draftRuns: number;
  partsScored: number;
  leafFires: number;
  retainedModelParameters: number;
  retainedPartVectors: number;
  modelLoaded: boolean;
  disposed: boolean;
}

function emptyLabels(): RubricLabels {
  return {
    systemContext: [],
    taskContext: [],
    functional: [],
    nonFunctional: [],
    target: [],
    consequents: [],
    successCriterions: [],
  };
}

function deriveDetails(labels: RubricLabels): RubricDetailDimensions & { context: number } {
  const { details } = countLeaves(labels);
  const has = (detail: RubricDetail, label: string): boolean => {
    const list = labels[detail] ?? [];
    return list.some((item) => item.trim().toLowerCase() === label.toLowerCase());
  };
  const ctxLeaves = details.systemContext + details.taskContext;
  const context = ctxLeaves === 0 ? 0 : ctxLeaves === 1 ? 10 : ctxLeaves === 2 ? 15 : 20;
  const systemContext = details.systemContext === 0 ? 0 : details.systemContext === 1 ? 10 : details.systemContext === 2 ? 15 : 20;
  const taskContext = details.taskContext === 0 ? 0 : details.taskContext === 1 ? 10 : details.taskContext === 2 ? 15 : 20;
  let functional: number;
  if (!has("functional", "Capability")) {
    functional = details.functional === 0 ? 0 : 5;
  } else {
    const obligations = details.functional - 1;
    functional = obligations === 0 ? 10 : obligations <= 2 ? 15 : 20;
  }
  const nonFunctional = details.nonFunctional === 0 ? 0 : details.nonFunctional === 1 ? 10 : details.nonFunctional === 2 ? 15 : 20;
  const hasSurface = has("target", "Surface");
  const hasWhat = has("target", "What changes there");
  const hasIntegration = has("target", "Integration point or new-code bound");
  let target: number;
  if (details.target === 0) target = 0;
  else if (hasIntegration && hasSurface) target = 20;
  else if (hasSurface && hasWhat) target = 15;
  else if (hasIntegration) target = 15;
  else if (hasSurface) target = 10;
  else target = 5;
  const conseqCount = details.consequents;
  let consequents: number;
  if (conseqCount === 0) consequents = 0;
  else if (conseqCount === 1) consequents = 5;
  else if (conseqCount === 2) consequents = 10;
  else if (conseqCount === 3) consequents = has("consequents", "Named cross-component consequence") ? 20 : 15;
  else consequents = 20;
  return { systemContext, taskContext, functional, nonFunctional, target, consequents, context };
}

const BUCKET_ORDER = new Map(LEAF_SPECS.map((spec, index) => [spec.key, index]));

function rankMissingLeaves(
  labels: RubricLabels,
  details: RubricDetailDimensions,
  tops: RubricTopDimensions,
  assessedBuckets: ReadonlyArray<string>,
): RankedMissingLeaf[] {
  const assessed = new Set(assessedBuckets);
  const present = new Set<string>();
  for (const key of LABEL_KEYS) {
    for (const label of labels[key] ?? []) present.add(`${key}::${label}`);
  }
  const missing: Omit<RankedMissingLeaf, "rank">[] = [];
  for (const key of LABEL_KEYS) {
    if (!assessed.has(key)) continue;
    const top: RubricTop | null = key === "successCriterions" ? "successCriterions" : key === "systemContext" || key === "taskContext" ? "context" : key === "nonFunctional" ? null : "changeReq";
    if (!top) continue;
    const detailScore = key === "successCriterions" ? tops.successCriterions : details[key];
    for (const spec of LEAF_SPECS) {
      if (spec.detail !== key || spec.conditional) continue;
      if (present.has(spec.key)) continue;
      const normalizedTop = tops[top] / TOP_WEIGHTS[top];
      missing.push({
        detail: spec.detail,
        leaf: spec.label,
        top,
        topScore: tops[top],
        topWeight: TOP_WEIGHTS[top],
        detailScore,
        normalizedTop: Number(normalizedTop.toFixed(4)),
        weakness: Number((1 - normalizedTop).toFixed(4)),
        order: BUCKET_ORDER.get(spec.key) ?? 999,
      });
    }
  }
  missing.sort((a, b) =>
    a.normalizedTop - b.normalizedTop
    || TOP_WEIGHTS[b.top] - TOP_WEIGHTS[a.top]
    || a.detailScore - b.detailScore
    || a.order - b.order);
  return missing.map((item, index) => ({ rank: index + 1, ...item }));
}

function stripScore(scored: ShallowHeadScore): Pick<ShallowHeadScore, "topProb" | "detailProb"> {
  return { topProb: scored.topProb, detailProb: scored.detailProb };
}

export interface LeafEvidencePart {
  partId: string;
  text: string | null;
  start: number | null;
  end: number | null;
  rawProb: number;
  gatedProb: number;
  threshold: number;
}

export interface LeafEvidenceRow {
  key: string;
  leaf: string;
  detail: LabelBucket;
  conditional: boolean;
  probability: number | null;
  rawProbability: number | null;
  threshold: number | null;
  present: boolean;
  parts: LeafEvidencePart[];
}

/** One row per canonical leaf, with the parts whose heads cleared its threshold. */
export function buildLeafEvidence(
  map: Pick<LearnedDraftMap, "parts" | "labels" | "evidence">,
  policy: Partial<ShallowHeadsPolicy> = {},
): LeafEvidenceRow[] {
  const parts = Array.isArray(map.parts) ? map.parts : [];
  const evidenceByKey = new Map<string, LearnedEvidence[]>();
  for (const item of map.evidence ?? []) {
    const list = evidenceByKey.get(item.key) ?? [];
    list.push(item);
    evidenceByKey.set(item.key, list);
  }
  return LEAF_SPECS.map((spec) => {
    let best: ScoredLeaf | null = null;
    for (const part of parts) {
      const leaf = part.leafScores?.[spec.key];
      if (!leaf) continue;
      if (!best || leaf.gatedProb > best.gatedProb) best = leaf;
    }
    const matched: LeafEvidencePart[] = (evidenceByKey.get(spec.key) ?? []).map((item) => {
      const part = parts.find((candidate) => candidate.id === item.partId);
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
    const evidenceBest = matched.reduce<LeafEvidencePart | null>(
      (top, item) => (!top || item.gatedProb > top.gatedProb ? item : top),
      null,
    );
    const threshold = best?.threshold
      ?? evidenceBest?.threshold
      ?? policy.leafThresholds?.[spec.key]
      ?? policy.leafThreshold
      ?? null;
    return {
      key: spec.key,
      leaf: spec.label,
      detail: spec.detail,
      conditional: spec.conditional,
      probability: best?.gatedProb ?? evidenceBest?.gatedProb ?? null,
      rawProbability: best?.rawProb ?? evidenceBest?.rawProb ?? null,
      threshold,
      present: !!map.labels?.[spec.detail]?.includes(spec.label),
      parts: matched,
    };
  });
}

export function createLearnedDraftLabeller(options: {
  encoder: MinilmEncoder;
  tokenizer: MinilmTokenizer;
  artifact: { model: ShallowHeadsModel } & Omit<ShallowHeadsArtifact, "model">;
  modelHash?: string | null;
  policy?: Partial<ShallowHeadsPolicy>;
  engine?: LearnedEngineOptions;
}) {
  const { encoder, tokenizer, artifact } = options;
  const policy: ShallowHeadsPolicy = { ...artifact.policy, ...(options.policy ?? {}) };
  const maxCached = options.engine?.maxCachedPartVectors ?? DEFAULT_MAX_CACHED_PART_VECTORS;
  const includeLeafScores = options.engine?.includeLeafScores ?? false;
  const partCache = new Map<string, Float32Array>();
  let disposed = false;
  const stats: LearnedEngineStats = {
    partCacheHits: 0,
    partCacheMisses: 0,
    partEmbeddingsCreated: 0,
    partCacheEvictions: 0,
    draftRuns: 0,
    partsScored: 0,
    leafFires: 0,
    retainedModelParameters: artifact.model.weights.length + artifact.model.biases.length,
    retainedPartVectors: 0,
    modelLoaded: true,
    disposed: false,
  };

  function cachedVector(partText: string): Float32Array | null {
    const key = partContentHash(partText);
    const hit = partCache.get(key);
    if (hit) {
      stats.partCacheHits++;
      partCache.delete(key);
      partCache.set(key, hit);
      return hit;
    }
    stats.partCacheMisses++;
    return null;
  }

  function storeVector(partText: string, vector: Float32Array): void {
    const key = partContentHash(partText);
    partCache.set(key, vector);
    stats.partEmbeddingsCreated++;
    while (partCache.size > maxCached) {
      const oldest = partCache.keys().next().value;
      if (oldest === undefined) break;
      partCache.delete(oldest);
      stats.partCacheEvictions++;
    }
  }

  function analyzeDraft(draftText: string): LearnedDraftMap {
    if (disposed) throw new Error("learned-tier engine disposed");
    stats.draftRuns++;
    const text = String(draftText ?? "");
    const rawParts = splitDraftParts(text);
    const labels = emptyLabels();
    const evidence: LearnedEvidence[] = [];
    const parts: LearnedPart[] = [];
    const signalCounts: Record<string, number> = {};

    for (const part of rawParts) {
      let vector = cachedVector(part.text);
      if (!vector) {
        vector = encoder.encodeText(part.text, tokenizer);
        storeVector(part.text, vector);
      }
      const scored = scoreShallowHeads(artifact.model, vector, policy);
      stats.partsScored++;
      const confidence = minFiredConfidence(scored);
      for (const hit of scored.fired) {
        if (!labels[hit.detail].includes(hit.label)) labels[hit.detail].push(hit.label);
        evidence.push({
          detail: hit.detail,
          label: hit.label,
          key: hit.key,
          partId: part.id,
          span: { start: part.start, end: part.end },
          signal: "learned-head",
          rawProb: Number(hit.rawProb.toFixed(4)),
          gatedProb: Number(hit.gatedProb.toFixed(4)),
          threshold: hit.threshold,
        });
        stats.leafFires++;
        signalCounts["learned-head"] = (signalCounts["learned-head"] ?? 0) + 1;
      }
      const fired = scored.fired.map((hit) => ({
        key: hit.key,
        detail: hit.detail,
        label: hit.label,
        conditional: hit.conditional,
        rawProb: Number(hit.rawProb.toFixed(4)),
        gatedProb: Number(hit.gatedProb.toFixed(4)),
        threshold: hit.threshold,
      }));
      const { topProb, detailProb } = stripScore(scored);
      const leafScores = includeLeafScores
        ? Object.fromEntries(Object.entries(scored.leaves).map(([key, leaf]) => [key, {
            key: leaf.key,
            detail: leaf.detail,
            label: leaf.label,
            conditional: leaf.conditional,
            logit: leaf.logit,
            gatedLogit: leaf.gatedLogit,
            rawProb: Number(leaf.rawProb.toFixed(4)),
            gatedProb: Number(leaf.gatedProb.toFixed(4)),
            threshold: leaf.threshold,
            present: leaf.present,
          }]))
        : undefined;
      parts.push({
        id: part.id,
        text: part.text,
        start: part.start,
        end: part.end,
        confidence,
        maxLeafProb: Number(scored.maxLeafGatedProb.toFixed(4)),
        firedCount: scored.fired.length,
        topProb: Object.fromEntries(Object.entries(topProb).map(([key, value]) => [key, Number(value.toFixed(4))])),
        detailProb: Object.fromEntries(Object.entries(detailProb).map(([key, value]) => [key, Number(value.toFixed(4))])),
        firedLeaves: fired,
        ...(leafScores ? { leafScores } : {}),
      });
    }

    const modelConfidence = parts.length ? Math.min(...parts.map((part) => part.confidence)) : 0;
    const counts = countLeaves(labels);
    const details = deriveDetails(labels);
    const tops = deriveTops(labels);
    const score = weightedTotal(tops);
    const missing = rankMissingLeaves(labels, details, tops, LABEL_KEYS);
    return {
      promptHash: hashPrompt(text),
      rubricVersion: RUBRIC_VERSION,
      labeller: "learned-shallow-heads",
      featureMode: "embedding",
      modelHash: options.modelHash ?? artifact.modelHash ?? null,
      fallbackUsed: false,
      fallbackReason: null,
      parts,
      labels,
      evidence,
      leafCounts: counts.details,
      details,
      proofKinds: counts.proofKinds,
      tops,
      score,
      level: levelForScore(score),
      assessedBuckets: LABEL_KEYS,
      missing,
      modelConfidence: Number(modelConfidence.toFixed(4)),
      signals: { leafEvidenceCount: evidence.length, bySignal: signalCounts },
    };
  }

  function dispose(): void {
    disposed = true;
    partCache.clear();
    stats.retainedPartVectors = 0;
    stats.retainedModelParameters = 0;
    stats.modelLoaded = false;
    stats.disposed = true;
  }

  function snapshotStats(): LearnedEngineStats {
    return { ...stats, retainedPartVectors: partCache.size };
  }

  return { analyzeDraft, dispose, stats: snapshotStats, policy, artifact };
}

export { LEAF_SPECS, LEAF_SPEC_BY_KEY };
