// Self-contained MiniLM-L6-v2 q8 encoder: WordPiece tokenizer and the BERT
// forward pass over the compact asset written by scripts/export-minilm-assets.mjs.
// Zero runtime dependencies: no ONNX runtime, no Transformers.js, no native addon.

export const MINILM_FORMAT = "prompt-preflight-minilm-v1";
export const MINILM_MODEL_ID = "Xenova/all-MiniLM-L6-v2";
export const MINILM_DTYPE = "q8";
export const MINILM_EMBEDDING_DIM = 384;
export const MINILM_HIDDEN_SIZE = 384;
export const MINILM_INTERMEDIATE_SIZE = 1536;
export const MINILM_LAYERS = 6;
export const MINILM_HEADS = 12;
export const MINILM_HEAD_DIM = 32;
export const MINILM_MAX_POSITIONS = 512;

const MAGIC = "PFMINI1\n";
const DATA_OFFSET = MAGIC.length + 4;
const LN_EPS = Math.fround(1e-12);
const GELU_DIV = Math.fround(1.4142135381698608);
const GELU_HALF = 0.5;
const ATTENTION_DIV = Math.fround(5.656854152679443);

export type MinilmTensorDType = "uint8" | "int8" | "float32";

export interface MinilmTensorInfo {
  dtype: MinilmTensorDType;
  shape: number[];
  offset: number;
  bytes: number;
}

export interface MinilmHeader {
  format: string;
  modelId: string;
  dtype: string;
  hiddenSize: number;
  intermediateSize: number;
  numLayers: number;
  numHeads: number;
  headDim: number;
  vocabularySize: number;
  maxPositionEmbeddings: number;
  sourceModelSha256: string;
  tensors: Record<string, MinilmTensorInfo>;
}

interface LinearLayer {
  weight: Int8Array;
  scale: Float32Array;
  bias: Float32Array;
  inDim: number;
  outDim: number;
}

interface EncoderLayer {
  query: LinearLayer;
  key: LinearLayer;
  value: LinearLayer;
  attnOutput: LinearLayer;
  ffUp: LinearLayer;
  ffDown: LinearLayer;
  attnLayerNormWeight: Float32Array;
  attnLayerNormBias: Float32Array;
  outLayerNormWeight: Float32Array;
  outLayerNormBias: Float32Array;
}

export interface MinilmModel {
  header: MinilmHeader;
  wordWeight: Uint8Array;
  wordScale: number;
  wordZeroPoint: number;
  positionWeight: Uint8Array;
  positionScale: number;
  positionZeroPoint: number;
  tokenTypeWeight: Uint8Array;
  tokenTypeScale: number;
  tokenTypeZeroPoint: number;
  embeddingLayerNormWeight: Float32Array;
  embeddingLayerNormBias: Float32Array;
  layers: EncoderLayer[];
}

function readTensorHeader(header: MinilmHeader, name: string): MinilmTensorInfo {
  const info = header.tensors[name];
  if (!info) throw new Error(`minilm asset is missing tensor ${name}`);
  return info;
}

function makeBytes(payload: Uint8Array, info: MinilmTensorInfo, name: string): Uint8Array {
  if (info.offset < 0 || info.bytes < 0 || info.offset + info.bytes > payload.length) {
    throw new Error(`minilm tensor ${name} is out of range`);
  }
  return payload.subarray(info.offset, info.offset + info.bytes);
}

function makeInt8View(payload: Uint8Array, info: MinilmTensorInfo, name: string): Int8Array {
  const bytes = makeBytes(payload, info, name);
  if (bytes.byteOffset % 1 !== 0) throw new Error(`minilm tensor ${name} is misaligned`);
  return new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function makeFloat32View(payload: Uint8Array, info: MinilmTensorInfo, name: string): Float32Array {
  const bytes = makeBytes(payload, info, name);
  if (bytes.byteOffset % 4 !== 0) throw new Error(`minilm tensor ${name} is not 4-byte aligned`);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
}

/** Parse the compact MiniLM asset. The returned views share the input buffer. */
export function loadMinilmModel(bytes: Uint8Array): MinilmModel {
  if (bytes.byteLength < DATA_OFFSET) throw new Error("minilm asset is truncated");
  for (let i = 0; i < MAGIC.length; i++) {
    if (bytes[i] !== MAGIC.charCodeAt(i)) throw new Error("minilm asset has a bad magic header");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(MAGIC.length, true);
  if (headerLength <= 0 || DATA_OFFSET + headerLength > bytes.byteLength) throw new Error("minilm asset header is out of range");
  const headerText = new TextDecoder().decode(bytes.subarray(DATA_OFFSET, DATA_OFFSET + headerLength));
  let header: MinilmHeader;
  try {
    header = JSON.parse(headerText) as MinilmHeader;
  } catch {
    throw new Error("minilm asset header is not valid JSON");
  }
  if (header?.format !== MINILM_FORMAT) throw new Error(`unsupported minilm asset format ${String(header?.format)}`);
  if (header.modelId !== MINILM_MODEL_ID || header.dtype !== MINILM_DTYPE) {
    throw new Error(`minilm asset identity ${header.modelId}/${header.dtype} is not supported`);
  }
  if (
    header.hiddenSize !== MINILM_HIDDEN_SIZE
    || header.intermediateSize !== MINILM_INTERMEDIATE_SIZE
    || header.numLayers !== MINILM_LAYERS
    || header.numHeads !== MINILM_HEADS
    || header.headDim !== MINILM_HEAD_DIM
    || header.maxPositionEmbeddings !== MINILM_MAX_POSITIONS
  ) {
    throw new Error("minilm asset dimensions do not match the supported MiniLM-L6-v2 layout");
  }
  const dataStart = DATA_OFFSET + headerLength;
  const absoluteStart = bytes.byteOffset + dataStart;
  let payload: Uint8Array;
  if (absoluteStart % 4 === 0) {
    payload = new Uint8Array(bytes.buffer, absoluteStart, bytes.byteLength - dataStart);
  } else {
    payload = bytes.slice(dataStart);
  }

  const embedding = (label: string, rows: number) => {
    const weightInfo = readTensorHeader(header, `embeddings.${label}.weight`);
    if (weightInfo.dtype !== "uint8" || weightInfo.bytes !== rows * MINILM_HIDDEN_SIZE) {
      throw new Error(`minilm embedding ${label} has an unexpected shape`);
    }
    const weight = makeBytes(payload, weightInfo, `embeddings.${label}.weight`);
    const scale = makeFloat32View(payload, readTensorHeader(header, `embeddings.${label}.scale`), `embeddings.${label}.scale`)[0];
    const zeroPoint = makeBytes(payload, readTensorHeader(header, `embeddings.${label}.zero_point`), `embeddings.${label}.zero_point`)[0];
    if (!Number.isFinite(scale)) throw new Error(`minilm embedding ${label} has a non-finite scale`);
    return { weight, scale, zeroPoint };
  };

  const linearLayer = (layer: number, label: string, inDim: number, outDim: number): LinearLayer => {
    const weightInfo = readTensorHeader(header, `layer.${layer}.${label}.weight`);
    if (weightInfo.dtype !== "int8" || weightInfo.bytes !== inDim * outDim) {
      throw new Error(`minilm layer ${layer} ${label} weight has an unexpected shape`);
    }
    const scale = makeFloat32View(payload, readTensorHeader(header, `layer.${layer}.${label}.scale`), `layer.${layer}.${label}.scale`);
    const bias = makeFloat32View(payload, readTensorHeader(header, `layer.${layer}.${label}.bias`), `layer.${layer}.${label}.bias`);
    if (scale.length !== outDim || bias.length !== outDim) {
      throw new Error(`minilm layer ${layer} ${label} scale or bias has an unexpected shape`);
    }
    return {
      weight: makeInt8View(payload, weightInfo, `layer.${layer}.${label}.weight`),
      scale,
      bias,
      inDim,
      outDim,
    };
  };

  const floatVector = (name: string, length: number): Float32Array => {
    const info = readTensorHeader(header, name);
    if (info.dtype !== "float32" || info.bytes !== length * 4) throw new Error(`minilm tensor ${name} has an unexpected shape`);
    return makeFloat32View(payload, info, name);
  };

  const word = embedding("word", header.vocabularySize);
  const position = embedding("position", header.maxPositionEmbeddings);
  const tokenType = embedding("token_type", 2);
  const layers: EncoderLayer[] = [];
  for (let layer = 0; layer < MINILM_LAYERS; layer++) {
    layers.push({
      query: linearLayer(layer, "query", MINILM_HIDDEN_SIZE, MINILM_HIDDEN_SIZE),
      key: linearLayer(layer, "key", MINILM_HIDDEN_SIZE, MINILM_HIDDEN_SIZE),
      value: linearLayer(layer, "value", MINILM_HIDDEN_SIZE, MINILM_HIDDEN_SIZE),
      attnOutput: linearLayer(layer, "attn_output", MINILM_HIDDEN_SIZE, MINILM_HIDDEN_SIZE),
      ffUp: linearLayer(layer, "ff_up", MINILM_HIDDEN_SIZE, MINILM_INTERMEDIATE_SIZE),
      ffDown: linearLayer(layer, "ff_down", MINILM_INTERMEDIATE_SIZE, MINILM_HIDDEN_SIZE),
      attnLayerNormWeight: floatVector(`layer.${layer}.attn_ln.weight`, MINILM_HIDDEN_SIZE),
      attnLayerNormBias: floatVector(`layer.${layer}.attn_ln.bias`, MINILM_HIDDEN_SIZE),
      outLayerNormWeight: floatVector(`layer.${layer}.out_ln.weight`, MINILM_HIDDEN_SIZE),
      outLayerNormBias: floatVector(`layer.${layer}.out_ln.bias`, MINILM_HIDDEN_SIZE),
    });
  }
  return {
    header,
    wordWeight: word.weight,
    wordScale: word.scale,
    wordZeroPoint: word.zeroPoint,
    positionWeight: position.weight,
    positionScale: position.scale,
    positionZeroPoint: position.zeroPoint,
    tokenTypeWeight: tokenType.weight,
    tokenTypeScale: tokenType.scale,
    tokenTypeZeroPoint: tokenType.zeroPoint,
    embeddingLayerNormWeight: floatVector("embeddings.layer_norm.weight", MINILM_HIDDEN_SIZE),
    embeddingLayerNormBias: floatVector("embeddings.layer_norm.bias", MINILM_HIDDEN_SIZE),
    layers,
  };
}

// ---------------------------------------------------------------------------
// BERT WordPiece tokenizer matching the Xenova/all-MiniLM-L6-v2 tokenizer.

export const CLS_TOKEN_ID = 101;
export const SEP_TOKEN_ID = 102;
export const UNK_TOKEN_ID = 100;
const MAX_INPUT_CHARS_PER_WORD = 100;
const MAX_SEQUENCE_LENGTH = 512;
const PUNCTUATION = "\\p{P}\\u0021-\\u002F\\u003A-\\u0040\\u005B-\\u0060\\u007B-\\u007E";
const PRETOKENIZER = new RegExp(`[^\\s${PUNCTUATION}]+|[${PUNCTUATION}]`, "gu");
const ADDED_TOKEN_PATTERN = /(\[PAD\]|\[UNK\]|\[CLS\]|\[SEP\]|\[MASK\])/g;
const ADDED_TOKENS = new Map<string, number>([
  ["[PAD]", 0],
  ["[UNK]", UNK_TOKEN_ID],
  ["[CLS]", CLS_TOKEN_ID],
  ["[SEP]", SEP_TOKEN_ID],
  ["[MASK]", 103],
]);

function isChineseChar(codePoint: number): boolean {
  return (
    (codePoint >= 19968 && codePoint <= 40959)
    || (codePoint >= 13312 && codePoint <= 19903)
    || (codePoint >= 131072 && codePoint <= 173791)
    || (codePoint >= 173824 && codePoint <= 177983)
    || (codePoint >= 177984 && codePoint <= 178207)
    || (codePoint >= 178208 && codePoint <= 183983)
    || (codePoint >= 63744 && codePoint <= 64255)
    || (codePoint >= 194560 && codePoint <= 195103)
  );
}

function isControlChar(char: string): boolean {
  if (char === "\t" || char === "\n" || char === "\r") return false;
  return /^\p{Cc}|\p{Cf}|\p{Co}|\p{Cs}$/u.test(char);
}

function cleanText(text: string): string {
  let output = "";
  for (const char of text) {
    const cp = char.charCodeAt(0);
    if (cp === 0 || cp === 65533 || isControlChar(char)) continue;
    output += /^\s$/u.test(char) ? " " : char;
  }
  return output;
}

function handleChineseChars(text: string): string {
  let output = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const cp = char.charCodeAt(0);
    output += isChineseChar(cp) ? ` ${char} ` : char;
  }
  return output;
}

function normalizeBert(text: string): string {
  let value = cleanText(text);
  value = handleChineseChars(value);
  value = value.toLowerCase();
  return value.normalize("NFD").replace(/\p{Mn}/gu, "");
}

export interface MinilmTokenizer {
  readonly vocabularySize: number;
  tokenize(text: string): number[];
}

/** Build the MiniLM WordPiece tokenizer from the newline-separated vocab asset. */
export function createMinilmTokenizer(vocabText: string): MinilmTokenizer {
  const tokens = vocabText.endsWith("\n") ? vocabText.slice(0, -1).split("\n") : vocabText.split("\n");
  if (tokens.length !== 30522) throw new Error(`minilm vocab has ${tokens.length} tokens, expected 30522`);
  const tokenToId = new Map<string, number>();
  for (let id = 0; id < tokens.length; id++) {
    const token = tokens[id];
    if (!token || token.includes("\n")) throw new Error(`minilm vocab token ${id} is invalid`);
    tokenToId.set(token, id);
  }
  const lookup = (token: string): number | undefined => ADDED_TOKENS.get(token) ?? tokenToId.get(token);

  const wordPiece = (token: string): string[] => {
    const chars = [...token];
    if (chars.length > MAX_INPUT_CHARS_PER_WORD) return ["[UNK]"];
    const pieces: string[] = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length;
      let match: string | null = null;
      while (start < end) {
        let candidate = chars.slice(start, end).join("");
        if (start > 0) candidate = `##${candidate}`;
        if (tokenToId.has(candidate)) {
          match = candidate;
          break;
        }
        end--;
      }
      if (match === null) return ["[UNK]"];
      pieces.push(match);
      start = end;
    }
    return pieces;
  };

  const tokenize = (text: string): number[] => {
    const tokenStrings: string[] = [];
    const sections = text.split(ADDED_TOKEN_PATTERN);
    for (const section of sections) {
      if (section.length === 0) continue;
      if (ADDED_TOKENS.has(section)) {
        tokenStrings.push(section);
        continue;
      }
      const normalized = normalizeBert(section);
      if (normalized.length === 0) continue;
      const words = normalized.trim().match(PRETOKENIZER) ?? [];
      for (const word of words) tokenStrings.push(...wordPiece(word));
    }
    tokenStrings.unshift("[CLS]");
    tokenStrings.push("[SEP]");
    const length = Math.min(tokenStrings.length, MAX_SEQUENCE_LENGTH);
    const ids = new Array<number>(length);
    for (let i = 0; i < length; i++) {
      const id = lookup(tokenStrings[i]);
      if (id === undefined) throw new Error(`minilm tokenizer produced an unknown token ${tokenStrings[i]}`);
      ids[i] = id;
    }
    return ids;
  };

  return { vocabularySize: tokens.length, tokenize };
}

// ---------------------------------------------------------------------------
// Quantized BERT forward pass. Float32 boundaries follow the ONNX graph:
// DynamicQuantizeLinear activations, per-output-column int8 weights and exact
// integer accumulation.

function roundHalfToEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

const SQRT_PI = Math.sqrt(Math.PI);

function erfExact(x: number): number {
  if (x === 0) return 0;
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  if (ax <= 2.5) {
    const z = ax * ax;
    let term = ax;
    let sum = term;
    for (let n = 1; n <= 200; n++) {
      term *= -z / n;
      const add = term / (2 * n + 1);
      sum += add;
      if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
    }
    return (sign * 2 * sum) / SQRT_PI;
  }
  let fraction = ax;
  let c = ax;
  let d = 0;
  for (let n = 1; n <= 200; n++) {
    const a = n / 2;
    d = ax + a * d;
    if (d === 0) d = 1e-300;
    c = ax + a / c;
    if (c === 0) c = 1e-300;
    d = 1 / d;
    const delta = c * d;
    fraction *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-ax * ax) / (SQRT_PI * fraction);
  return sign * (1 - erfc);
}

function geluExact(x: number): number {
  const divided = Math.fround(x / GELU_DIV);
  const erf = erfExact(divided);
  return Math.fround(0.5 * x * (1 + erf));
}

function layerNormInPlace(
  x: Float32Array,
  offset: number,
  dim: number,
  weight: Float32Array,
  bias: Float32Array,
): void {
  let sum = 0;
  for (let i = 0; i < dim; i++) sum += x[offset + i];
  const mean = sum / dim;
  let variance = 0;
  for (let i = 0; i < dim; i++) {
    const diff = x[offset + i] - mean;
    variance += diff * diff;
  }
  const inv = 1 / Math.sqrt(variance / dim + LN_EPS);
  for (let i = 0; i < dim; i++) {
    const normalized = (x[offset + i] - mean) * inv;
    x[offset + i] = Math.fround(normalized * weight[i] + bias[i]);
  }
}

/** Reusable scratch buffers; one encoder instance is not safe for concurrent calls. */
export class MinilmEncoder {
  readonly model: MinilmModel;
  private centered = new Int16Array(0);

  constructor(model: MinilmModel) {
    this.model = model;
  }

  private ensureCentered(length: number): Int16Array {
    if (this.centered.length < length) this.centered = new Int16Array(length);
    return this.centered;
  }

  private linear(
    x: Float32Array,
    seq: number,
    layer: LinearLayer,
    out: Float32Array,
  ): void {
    const { inDim, outDim, weight, scale, bias } = layer;
    const length = seq * inDim;
    let minimum = Infinity;
    let maximum = -Infinity;
    for (let i = 0; i < length; i++) {
      const value = x[i];
      if (value < minimum) minimum = value;
      if (value > maximum) maximum = value;
    }
    let activationScale = Math.fround((maximum - minimum) / 255);
    if (activationScale === 0) activationScale = 1;
    let zeroPoint = Math.round(-minimum / activationScale);
    if (zeroPoint < 0) zeroPoint = 0;
    else if (zeroPoint > 255) zeroPoint = 255;
    const centered = this.ensureCentered(length);
    for (let i = 0; i < length; i++) {
      let q = roundHalfToEven(Math.fround(x[i] / activationScale)) + zeroPoint;
      if (q < 0) q = 0;
      else if (q > 255) q = 255;
      centered[i] = q - zeroPoint;
    }

    for (let t = 0; t < seq; t++) {
      const aOffset = t * inDim;
      const outOffset = t * outDim;
      for (let j = 0; j < outDim; j += 8) {
        const w0 = j * inDim;
        const w1 = w0 + inDim;
        const w2 = w1 + inDim;
        const w3 = w2 + inDim;
        const w4 = w3 + inDim;
        const w5 = w4 + inDim;
        const w6 = w5 + inDim;
        const w7 = w6 + inDim;
        let s0 = 0;
        let s1 = 0;
        let s2 = 0;
        let s3 = 0;
        let s4 = 0;
        let s5 = 0;
        let s6 = 0;
        let s7 = 0;
        for (let k = 0; k < inDim; k++) {
          const activation = centered[aOffset + k];
          s0 += activation * weight[w0 + k];
          s1 += activation * weight[w1 + k];
          s2 += activation * weight[w2 + k];
          s3 += activation * weight[w3 + k];
          s4 += activation * weight[w4 + k];
          s5 += activation * weight[w5 + k];
          s6 += activation * weight[w6 + k];
          s7 += activation * weight[w7 + k];
        }
        out[outOffset + j] = Math.fround(Math.fround(s0) * Math.fround(activationScale * scale[j])) + bias[j];
        out[outOffset + j + 1] = Math.fround(Math.fround(s1) * Math.fround(activationScale * scale[j + 1])) + bias[j + 1];
        out[outOffset + j + 2] = Math.fround(Math.fround(s2) * Math.fround(activationScale * scale[j + 2])) + bias[j + 2];
        out[outOffset + j + 3] = Math.fround(Math.fround(s3) * Math.fround(activationScale * scale[j + 3])) + bias[j + 3];
        out[outOffset + j + 4] = Math.fround(Math.fround(s4) * Math.fround(activationScale * scale[j + 4])) + bias[j + 4];
        out[outOffset + j + 5] = Math.fround(Math.fround(s5) * Math.fround(activationScale * scale[j + 5])) + bias[j + 5];
        out[outOffset + j + 6] = Math.fround(Math.fround(s6) * Math.fround(activationScale * scale[j + 6])) + bias[j + 6];
        out[outOffset + j + 7] = Math.fround(Math.fround(s7) * Math.fround(activationScale * scale[j + 7])) + bias[j + 7];
      }
    }
  }

  private layerNormInput(x: Float32Array, seq: number, weight: Float32Array, bias: Float32Array): void {
    for (let t = 0; t < seq; t++) layerNormInPlace(x, t * MINILM_HIDDEN_SIZE, MINILM_HIDDEN_SIZE, weight, bias);
  }

  /** Encode one text into a normalized 384-dimensional mean-pooled vector. */
  encodeText(text: string, tokenizer: MinilmTokenizer): Float32Array {
    const ids = tokenizer.tokenize(text);
    const seq = ids.length;
    if (seq === 0 || seq > MINILM_MAX_POSITIONS) throw new Error(`minilm token sequence length ${seq} is invalid`);

    const model = this.model;
    const hidden = MINILM_HIDDEN_SIZE;
    const x = new Float32Array(seq * hidden);
    for (let t = 0; t < seq; t++) {
      const id = ids[t];
      if (id < 0 || id >= model.header.vocabularySize) throw new Error(`token id ${id} is out of range`);
      const wordOffset = id * hidden;
      const positionOffset = t * hidden;
      const xOffset = t * hidden;
      for (let d = 0; d < hidden; d++) {
        const word = Math.fround(Math.fround(model.wordWeight[wordOffset + d] - model.wordZeroPoint) * model.wordScale);
        const position = Math.fround(Math.fround(model.positionWeight[positionOffset + d] - model.positionZeroPoint) * model.positionScale);
        const tokenType = Math.fround(Math.fround(model.tokenTypeWeight[d] - model.tokenTypeZeroPoint) * model.tokenTypeScale);
        const sum = Math.fround(Math.fround(word + tokenType) + position);
        x[xOffset + d] = sum;
      }
    }
    this.layerNormInput(x, seq, model.embeddingLayerNormWeight, model.embeddingLayerNormBias);

    const query = new Float32Array(seq * hidden);
    const key = new Float32Array(seq * hidden);
    const value = new Float32Array(seq * hidden);
    const context = new Float32Array(seq * hidden);
    const projection = new Float32Array(seq * hidden);
    const feedForward = new Float32Array(seq * MINILM_INTERMEDIATE_SIZE);
    const scores = new Float32Array(seq);

    for (const layer of model.layers) {
      this.linear(x, seq, layer.query, query);
      this.linear(x, seq, layer.key, key);
      this.linear(x, seq, layer.value, value);

      context.fill(0);
      for (let head = 0; head < MINILM_HEADS; head++) {
        const headOffset = head * MINILM_HEAD_DIM;
        for (let i = 0; i < seq; i++) {
          const qOffset = i * hidden + headOffset;
          let maxScore = -Infinity;
          for (let j = 0; j < seq; j++) {
            const kOffset = j * hidden + headOffset;
            let dot = 0;
            for (let d = 0; d < MINILM_HEAD_DIM; d++) dot += query[qOffset + d] * key[kOffset + d];
            const score = Math.fround(dot) / ATTENTION_DIV;
            scores[j] = score;
            if (score > maxScore) maxScore = score;
          }
          let sumExp = 0;
          for (let j = 0; j < seq; j++) {
            const exp = Math.exp(scores[j] - maxScore);
            scores[j] = exp;
            sumExp += exp;
          }
          const cOffset = i * hidden + headOffset;
          for (let j = 0; j < seq; j++) {
            const weightValue = scores[j] / sumExp;
            const vOffset = j * hidden + headOffset;
            for (let d = 0; d < MINILM_HEAD_DIM; d++) context[cOffset + d] += weightValue * value[vOffset + d];
          }
        }
      }
      this.linear(context, seq, layer.attnOutput, projection);
      for (let i = 0; i < seq * hidden; i++) x[i] = Math.fround(x[i] + projection[i]);
      this.layerNormInput(x, seq, layer.attnLayerNormWeight, layer.attnLayerNormBias);

      this.linear(x, seq, layer.ffUp, feedForward);
      for (let i = 0; i < seq * MINILM_INTERMEDIATE_SIZE; i++) feedForward[i] = geluExact(feedForward[i]);
      this.linear(feedForward, seq, layer.ffDown, projection);
      for (let i = 0; i < seq * hidden; i++) x[i] = Math.fround(x[i] + projection[i]);
      this.layerNormInput(x, seq, layer.outLayerNormWeight, layer.outLayerNormBias);
    }

    const pooled = new Float32Array(hidden);
    for (let d = 0; d < hidden; d++) {
      let sum = 0;
      for (let t = 0; t < seq; t++) sum += x[t * hidden + d];
      pooled[d] = sum / seq;
    }
    let norm = 0;
    for (let d = 0; d < hidden; d++) norm += pooled[d] * pooled[d];
    norm = Math.sqrt(norm);
    for (let d = 0; d < hidden; d++) pooled[d] = pooled[d] / norm;
    return pooled;
  }
}
