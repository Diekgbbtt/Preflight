// 49 shallow logistic-regression heads over a 384-dimensional MiniLM vector.
// Pure TypeScript with no runtime dependency; the model weights arrive as one
// compact JSON artifact generated from the frozen prototype artifact.
import { DETAIL_LEAVES, PROOF_LEAVES, type LeafAttribute } from "../rubric";
import type { RubricDetail } from "../types";

export const TOP_KEYS = ["context", "changeReq", "successCriterions"] as const;
export type TopKey = (typeof TOP_KEYS)[number];
export const DETAIL_KEYS: ReadonlyArray<RubricDetail> = [
  "systemContext",
  "taskContext",
  "functional",
  "nonFunctional",
  "target",
  "consequents",
];
export const LABEL_KEYS = [...DETAIL_KEYS, "successCriterions"] as const;
export const PROOF_KEY = "successCriterions";
export const HEAD_COUNT = 49;
export const EMBEDDING_DIM = 384;

const TOP_FOR_BUCKET: Record<LabelBucket, TopKey | null> = {
  systemContext: "context",
  taskContext: "context",
  functional: "changeReq",
  nonFunctional: null,
  target: "changeReq",
  consequents: "changeReq",
  successCriterions: "successCriterions",
};

export type LabelBucket = RubricDetail | "successCriterions";

export interface LeafSpec {
  key: string;
  detail: LabelBucket;
  label: string;
  conditional: boolean;
  parentTop: TopKey | null;
}

function leavesFor(detail: LabelBucket, attributes: ReadonlyArray<LeafAttribute>): LeafSpec[] {
  return attributes.map((leaf) => ({
    key: `${detail}::${leaf.label}`,
    detail,
    label: leaf.label,
    conditional: !!leaf.conditional,
    parentTop: TOP_FOR_BUCKET[detail],
  }));
}

export const LEAF_SPECS: ReadonlyArray<LeafSpec> = [
  ...DETAIL_KEYS.flatMap((detail) => leavesFor(detail, DETAIL_LEAVES[detail])),
  ...leavesFor("successCriterions", PROOF_LEAVES),
];
export const LEAF_SPEC_BY_KEY = new Map(LEAF_SPECS.map((spec) => [spec.key, spec]));
export const LEAF_SPEC_BY_LABEL = new Map(LEAF_SPECS.map((spec) => [spec.label, spec]));
export const HEAD_KEYS: ReadonlyArray<string> = [
  ...TOP_KEYS.map((key) => `top::${key}`),
  ...DETAIL_KEYS.map((key) => `detail::${key}`),
  ...LEAF_SPECS.map((spec) => `leaf::${spec.key}`),
];
export const HEAD_INDEX = new Map(HEAD_KEYS.map((key, index) => [key, index]));

export interface SerializedShallowHeadsModel {
  version: string;
  rubricVersion: string;
  featureMode: string;
  dimension: number;
  embeddingDimension: number;
  headKeys: string[];
  leaves: Array<{ key: string; detail: string; label: string; conditional: boolean; parentTop: string | null }>;
  weightsB64: string;
  biasesB64: string;
  training?: unknown;
}

export interface ShallowHeadsModel {
  featureMode: string;
  dimension: number;
  embeddingDimension: number;
  headKeys: ReadonlyArray<string>;
  leaves: ReadonlyArray<{ key: string; detail: string; label: string; conditional: boolean; parentTop: string | null }>;
  weights: Float32Array;
  biases: Float32Array;
}

export interface ShallowHeadsPolicy {
  alphaDetail: number;
  alphaTop: number;
  leafThreshold: number;
  leafThresholds: Record<string, number>;
  detailThreshold: number;
  topThreshold: number;
  fallbackThreshold?: number;
  confidenceMode?: string;
}

export interface ShallowHeadsArtifact {
  format: string;
  createdAt: string;
  rubricVersion: string;
  modelId: string;
  embeddingDim: number;
  featureMode: string;
  modelHash: string;
  policy: ShallowHeadsPolicy;
  model: SerializedShallowHeadsModel;
}

export interface ScoredLeaf {
  key: string;
  detail: LabelBucket;
  label: string;
  conditional: boolean;
  logit: number;
  gatedLogit: number;
  rawProb: number;
  gatedProb: number;
  threshold: number;
  present: boolean;
}

export interface FiredLeaf {
  key: string;
  detail: LabelBucket;
  label: string;
  conditional: boolean;
  rawProb: number;
  gatedProb: number;
  threshold: number;
}

export interface ShallowHeadScore {
  topProb: Record<TopKey, number>;
  detailProb: Record<RubricDetail, number>;
  topPresent: Record<TopKey, boolean>;
  detailPresent: Record<RubricDetail, boolean>;
  leaves: Record<string, ScoredLeaf>;
  fired: FiredLeaf[];
  maxLeafGatedProb: number;
}

export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < alphabet.length; i++) table[alphabet.charCodeAt(i)] = i;
  return table;
})();

function decodeBase64(input: string): Uint8Array {
  let padding = 0;
  if (input.endsWith("==")) padding = 2;
  else if (input.endsWith("=")) padding = 1;
  const output = new Uint8Array(((input.length * 3) / 4) - padding);
  let out = 0;
  for (let i = 0; i < input.length; i += 4) {
    const a = BASE64_LOOKUP[input.charCodeAt(i)] ?? -1;
    const b = BASE64_LOOKUP[input.charCodeAt(i + 1)] ?? -1;
    const c = input[i + 2] === "=" ? 0 : (BASE64_LOOKUP[input.charCodeAt(i + 2)] ?? -1);
    const d = input[i + 3] === "=" ? 0 : (BASE64_LOOKUP[input.charCodeAt(i + 3)] ?? -1);
    if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error("shallow-heads artifact has invalid base64");
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (out < output.length) output[out++] = (triple >> 16) & 0xff;
    if (out < output.length) output[out++] = (triple >> 8) & 0xff;
    if (out < output.length) output[out++] = triple & 0xff;
  }
  return output;
}

function decodeFloat32(input: string): Float32Array {
  const bytes = decodeBase64(input);
  if (bytes.byteOffset % 4 !== 0) throw new Error("shallow-heads weights are misaligned");
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
}

export function deserializeShallowHeads(doc: SerializedShallowHeadsModel): ShallowHeadsModel {
  if (doc.headKeys?.length !== HEAD_COUNT) throw new Error(`shallow heads have ${doc.headKeys?.length ?? 0} heads, expected ${HEAD_COUNT}`);
  if (doc.leaves?.length !== LEAF_SPECS.length) throw new Error("shallow-heads leaves do not match the rubric");
  for (let i = 0; i < LEAF_SPECS.length; i++) {
    const expected = LEAF_SPECS[i];
    const actual = doc.leaves[i];
    if (
      actual.key !== expected.key
      || actual.detail !== expected.detail
      || actual.label !== expected.label
      || actual.conditional !== expected.conditional
      || actual.parentTop !== expected.parentTop
    ) {
      throw new Error(`shallow-heads leaf ${i} does not match the rubric`);
    }
  }
  for (let i = 0; i < HEAD_KEYS.length; i++) {
    if (doc.headKeys[i] !== HEAD_KEYS[i]) throw new Error(`shallow-heads head key ${i} does not match the rubric`);
  }
  if (doc.dimension !== EMBEDDING_DIM || doc.embeddingDimension !== EMBEDDING_DIM || doc.featureMode !== "embedding") {
    throw new Error("shallow-heads model is not the pure 384-d embedding model");
  }
  const weights = decodeFloat32(doc.weightsB64);
  const biases = decodeFloat32(doc.biasesB64);
  if (weights.length !== HEAD_COUNT * doc.dimension) throw new Error(`shallow-heads weights have ${weights.length} values`);
  if (biases.length !== HEAD_COUNT) throw new Error(`shallow-heads biases have ${biases.length} values`);
  return {
    featureMode: doc.featureMode,
    dimension: doc.dimension,
    embeddingDimension: doc.embeddingDimension,
    headKeys: doc.headKeys,
    leaves: doc.leaves,
    weights,
    biases,
  };
}

/** Parse the runtime JSON model artifact and validate its rubric and layout invariants. */
export function parseShallowHeadsArtifact(text: string): { artifact: Omit<ShallowHeadsArtifact, "model"> & { model: ShallowHeadsModel }; artifactJson: ShallowHeadsArtifact } {
  let doc: ShallowHeadsArtifact;
  try {
    doc = JSON.parse(text) as ShallowHeadsArtifact;
  } catch {
    throw new Error("shallow-heads artifact is not valid JSON");
  }
  if (doc?.format !== "learned-tier-model-v1") throw new Error(`unsupported shallow-heads artifact format ${String(doc?.format)}`);
  if (doc.featureMode !== "embedding" || doc.embeddingDim !== EMBEDDING_DIM) throw new Error("shallow-heads artifact has an unsupported feature mode or dimension");
  if (!doc.policy || !doc.model) throw new Error("shallow-heads artifact is missing policy or model");
  if (doc.policy.confidenceMode !== undefined && doc.policy.confidenceMode !== "min-fired") {
    throw new Error(`unsupported shallow-heads confidence mode ${doc.policy.confidenceMode}`);
  }
  const model = deserializeShallowHeads(doc.model);
  return { artifact: { ...doc, model }, artifactJson: doc };
}

export function scoreShallowHeads(
  model: ShallowHeadsModel,
  embedding: ArrayLike<number>,
  policy: ShallowHeadsPolicy,
): ShallowHeadScore {
  if (embedding.length !== model.dimension) throw new Error(`embedding dimension ${embedding.length} does not match ${model.dimension}`);
  const logits = new Float32Array(HEAD_COUNT);
  const dim = model.dimension;
  for (let h = 0; h < HEAD_COUNT; h++) {
    let z = model.biases[h];
    const offset = h * dim;
    for (let d = 0; d < dim; d++) z += model.weights[offset + d] * embedding[d];
    logits[h] = z;
  }

  const topProb = {} as Record<TopKey, number>;
  const topPresent = {} as Record<TopKey, boolean>;
  for (const key of TOP_KEYS) {
    const probability = sigmoid(logits[HEAD_INDEX.get(`top::${key}`)!]);
    topProb[key] = probability;
    topPresent[key] = probability >= policy.topThreshold;
  }
  const detailProb = {} as Record<RubricDetail, number>;
  const detailPresent = {} as Record<RubricDetail, boolean>;
  for (const key of DETAIL_KEYS) {
    const probability = sigmoid(logits[HEAD_INDEX.get(`detail::${key}`)!]);
    detailProb[key] = probability;
    detailPresent[key] = probability >= policy.detailThreshold;
  }

  const leaves: Record<string, ScoredLeaf> = {};
  const fired: FiredLeaf[] = [];
  let maxLeafGatedProb = 0;
  for (const spec of LEAF_SPECS) {
    const zLeaf = logits[HEAD_INDEX.get(`leaf::${spec.key}`)!];
    const zDetail = spec.detail === PROOF_KEY ? 0 : logits[HEAD_INDEX.get(`detail::${spec.detail}`)!];
    const zTop = spec.parentTop ? logits[HEAD_INDEX.get(`top::${spec.parentTop}`)!] : 0;
    const gatedLogit = zLeaf + policy.alphaDetail * zDetail + policy.alphaTop * zTop;
    const rawProb = sigmoid(zLeaf);
    const gatedProb = sigmoid(gatedLogit);
    const threshold = policy.leafThresholds?.[spec.key] ?? policy.leafThreshold;
    const present = gatedProb >= threshold;
    if (gatedProb > maxLeafGatedProb) maxLeafGatedProb = gatedProb;
    leaves[spec.key] = {
      key: spec.key,
      detail: spec.detail,
      label: spec.label,
      conditional: spec.conditional,
      logit: zLeaf,
      gatedLogit,
      rawProb,
      gatedProb,
      threshold,
      present,
    };
    if (present) {
      fired.push({
        key: spec.key,
        detail: spec.detail,
        label: spec.label,
        conditional: spec.conditional,
        rawProb,
        gatedProb,
        threshold,
      });
    }
  }
  return { topProb, detailProb, topPresent, detailPresent, leaves, fired, maxLeafGatedProb };
}

/** Part confidence under the calibrated min-fired policy: empty predictions never count as confident. */
export function minFiredConfidence(scored: ShallowHeadScore): number {
  if (scored.fired.length === 0) return 0;
  return Number(Math.min(...scored.fired.map((leaf) => leaf.gatedProb)).toFixed(4));
}
