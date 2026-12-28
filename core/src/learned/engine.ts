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
  type LeafSpec,
  type ScoredLeaf,
  type ShallowHeadScore,
  type ShallowHeadsArtifact,
  type ShallowHeadsModel,
  type ShallowHeadsPolicy,
} from "./shallow-heads";
import { MinilmEncoder, type MinilmTokenizer } from "./minilm";
import { partContentHash, splitDraftParts } from "./parts";

export const DEFAULT_MAX_CACHED_PART_VECTORS = 64;
export const MISSING_PROBABILITY_WEIGHT = 0.5;
/** A part contributes to a missing leaf when its head score reaches half the leaf threshold. */
export const TARGET_SENTENCE_FLOOR_RATIO = 0.5;
const TOP_WEIGHTS: Record<RubricTop, number> = { context: 25, changeReq: 50, successCriterions: 25 };
const TOP_KEYS: ReadonlyArray<RubricTop> = ["context", "changeReq", "successCriterions"];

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
  top: RubricTop | null;
  topScore: number | null;
  topWeight: number | null;
  detailScore: number;
  normalizedTop: number | null;
  weakness: number | null;
  order: number;
  conditional: boolean;
  missingProbability: number;
  priority: number;
  counterfactualFloor: number;
  counterfactualScore: number;
  targetSentences: string[];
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

function cloneLabels(labels: RubricLabels): RubricLabels {
  return {
    systemContext: [...(labels.systemContext ?? [])],
    taskContext: [...(labels.taskContext ?? [])],
    functional: [...(labels.functional ?? [])],
    nonFunctional: [...(labels.nonFunctional ?? [])],
    target: [...(labels.target ?? [])],
    consequents: [...(labels.consequents ?? [])],
    successCriterions: [...(labels.successCriterions ?? [])],
  };
}

function withLeaf(labels: RubricLabels, spec: LeafSpec): RubricLabels {
  const next = cloneLabels(labels);
  if (!next[spec.detail].includes(spec.label)) next[spec.detail].push(spec.label);
  return next;
}

function topForBucket(key: LabelBucket): RubricTop | null {
  if (key === "successCriterions") return "successCriterions";
  if (key === "systemContext" || key === "taskContext") return "context";
  if (key === "nonFunctional") return null;
  return "changeReq";
}

/**
 * Dynamic missing-leaf ranking. Non-conditional leaves rank first; conditional
 * leaves, including every nonFunctional leaf, rank after them. Each group is
 * sorted greedily: after a leaf is picked it is treated as satisfied, so the
 * next pick sees the updated tops and can move to another weakest top.
 */
export function rankMissingLeaves(
  labels: RubricLabels,
  details: RubricDetailDimensions,
  tops: RubricTopDimensions,
  assessedBuckets: ReadonlyArray<string>,
  options: {
    leafProbabilities?: ReadonlyMap<string, number>;
    targetSentences?: ReadonlyMap<string, readonly string[]>;
  } = {},
): RankedMissingLeaf[] {
  const assessed = new Set(assessedBuckets);
  const present = new Set<string>();
  for (const key of LABEL_KEYS) {
    for (const label of labels[key] ?? []) present.add(`${key}::${label}`);
  }
  const groups: Array<Array<{
    spec: LeafSpec;
    top: RubricTop | null;
    detailScore: number;
    order: number;
    probability: number;
    conditional: boolean;
  }>> = [[], []];
  for (const key of LABEL_KEYS) {
    if (!assessed.has(key)) continue;
    const top = topForBucket(key);
    const detailScore = key === "successCriterions" ? tops.successCriterions : details[key];
    for (const spec of LEAF_SPECS) {
      if (spec.detail !== key) continue;
      if (present.has(spec.key)) continue;
      const conditional = spec.conditional || key === "nonFunctional";
      groups[conditional ? 1 : 0].push({
        spec,
        top,
        detailScore,
        order: BUCKET_ORDER.get(spec.key) ?? 999,
        probability: Math.max(0, Math.min(1, options.leafProbabilities?.get(spec.key) ?? 0)),
        conditional,
      });
    }
  }

  const ranked: Omit<RankedMissingLeaf, "rank">[] = [];
  for (const candidates of groups) {
    const remaining = [...candidates];
    const virtual = cloneLabels(labels);
    while (remaining.length > 0) {
      let best: (typeof remaining)[number] | null = null;
      let bestResult: {
        priority: number;
        counterfactualScore: number;
        counterfactualFloor: number;
        missingProbability: number;
        balanced: number;
      } | null = null;
      for (const candidate of remaining) {
        const missingProbability = 1 - candidate.probability;
        const plusTops = deriveTops(withLeaf(virtual, candidate.spec));
        const counterfactualFloor = Math.min(
          ...TOP_KEYS.map((key) => plusTops[key] / TOP_WEIGHTS[key]),
        );
        const counterfactualScore = weightedTotal(plusTops) / 100;
        const balanced = 0.5 * counterfactualFloor + 0.5 * counterfactualScore;
        const priority = MISSING_PROBABILITY_WEIGHT * missingProbability
          + (1 - MISSING_PROBABILITY_WEIGHT) * counterfactualFloor;
        const beats = !best || !bestResult
          || priority > bestResult.priority
          || (priority === bestResult.priority && balanced > bestResult.balanced)
          || (priority === bestResult.priority && balanced === bestResult.balanced && candidate.detailScore < best!.detailScore)
          || (priority === bestResult.priority && balanced === bestResult.balanced && candidate.detailScore === best!.detailScore && candidate.order < best!.order);
        if (beats) {
          best = candidate;
          bestResult = { priority, counterfactualScore, counterfactualFloor, missingProbability, balanced };
        }
      }
      if (!best || !bestResult) break;
      const top = best.top;
      const normalizedTop = top ? tops[top] / TOP_WEIGHTS[top] : null;
      ranked.push({
        detail: best.spec.detail,
        leaf: best.spec.label,
        top,
        topScore: top ? tops[top] : null,
        topWeight: top ? TOP_WEIGHTS[top] : null,
        detailScore: best.detailScore,
        normalizedTop: normalizedTop === null ? null : Number(normalizedTop.toFixed(4)),
        weakness: normalizedTop === null ? null : Number((1 - normalizedTop).toFixed(4)),
        order: best.order,
        conditional: best.conditional,
        missingProbability: Number(bestResult.missingProbability.toFixed(4)),
        priority: Number(bestResult.priority.toFixed(6)),
        counterfactualFloor: Number(bestResult.counterfactualFloor.toFixed(4)),
        counterfactualScore: Number(bestResult.counterfactualScore.toFixed(4)),
        targetSentences: [...(options.targetSentences?.get(best.spec.key) ?? [])],
      });
      const pickedIndex = remaining.indexOf(best);
      if (pickedIndex >= 0) remaining.splice(pickedIndex, 1);
      const nextVirtual = withLeaf(virtual, best.spec);
      for (const key of LABEL_KEYS) virtual[key] = nextVirtual[key];
    }
  }
  return ranked.map((item, index) => ({ rank: index + 1, ...item }));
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
    const maxLeafPresence = new Map<string, number>();
    const targetSentences = new Map<string, string[]>();

    for (const part of rawParts) {
      let vector = cachedVector(part.text);
      if (!vector) {
        vector = encoder.encodeText(part.text, tokenizer);
        storeVector(part.text, vector);
      }
      const scored = scoreShallowHeads(artifact.model, vector, policy);
      stats.partsScored++;
      const confidence = minFiredConfidence(scored);
      for (const spec of LEAF_SPECS) {
        const leaf = scored.leaves[spec.key];
        if (!leaf) continue;
        const previous = maxLeafPresence.get(spec.key) ?? 0;
        if (leaf.gatedProb > previous) maxLeafPresence.set(spec.key, leaf.gatedProb);
        // Each leaf head reads the same part vector independently. A below-threshold
        // part can therefore contribute to several leaf attributes.
        if (!leaf.present && leaf.gatedProb >= leaf.threshold * TARGET_SENTENCE_FLOOR_RATIO) {
          const sentences = targetSentences.get(spec.key) ?? [];
          sentences.push(part.text);
          targetSentences.set(spec.key, sentences);
        }
      }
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
    const missing = rankMissingLeaves(labels, details, tops, LABEL_KEYS, {
      leafProbabilities: maxLeafPresence,
      targetSentences,
    });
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
