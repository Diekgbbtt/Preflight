// Export the source ONNX MiniLM model, WordPiece vocab and shallow-heads model
// into the compact, self-contained assets consumed by the learned-tier runtime.
// Node built-ins only.
//
// Usage:
//   node scripts/export-learned-tier-assets.mjs \
//     --onnx path/to/model_quantized.onnx \
//     --tokenizer path/to/tokenizer.json \
//     --model prototype/learned-tier/model/learned-tier-model.json \
//     --out assets/learned-tier
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlibConstants } from "node:zlib";

const MAGIC = Buffer.from("PFMINI1\n", "ascii");
const FORMAT = "prompt-preflight-minilm-v1";
const HIDDEN = 384;
const INTERMEDIATE = 1536;
const LAYERS = 6;
const HEADS = 12;
const HEAD_DIM = HIDDEN / HEADS;
const VOCAB = 30522;
const MAX_POSITIONS = 512;

function readVarint(buf, offset) {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (true) {
    const byte = buf[pos++];
    value |= (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return [value, pos];
    shift += 7;
  }
}

function* fields(buf) {
  let pos = 0;
  while (pos < buf.length) {
    let key;
    [key, pos] = readVarint(buf, pos);
    const field = Math.floor(key / 8);
    const wire = key & 7;
    let value;
    if (wire === 0) {
      [value, pos] = readVarint(buf, pos);
    } else if (wire === 1) {
      value = buf.subarray(pos, pos + 8);
      pos += 8;
    } else if (wire === 2) {
      let len;
      [len, pos] = readVarint(buf, pos);
      value = buf.subarray(pos, pos + len);
      pos += len;
    } else if (wire === 5) {
      value = buf.subarray(pos, pos + 4);
      pos += 4;
    } else {
      throw new Error(`unsupported protobuf wire type ${wire} at ${pos}`);
    }
    yield [field, wire, value];
  }
}

function packedVarints(buf) {
  const out = [];
  let pos = 0;
  while (pos < buf.length) {
    let value;
    [value, pos] = readVarint(buf, pos);
    out.push(value);
  }
  return out;
}

function decodeTensor(buf) {
  const tensor = { name: "", dims: [], dataType: 0, raw: null, floatData: [], int32Data: [] };
  for (const [field, wire, value] of fields(buf)) {
    if (field === 1) {
      if (wire === 0) tensor.dims.push(value);
      else tensor.dims.push(...packedVarints(value));
    } else if (field === 2) {
      tensor.dataType = value;
    } else if (field === 4) {
      if (wire === 2) {
        for (let i = 0; i < value.length; i += 4) tensor.floatData.push(value.readFloatLE(i));
      } else {
        tensor.floatData.push(value.readFloatLE(0));
      }
    } else if (field === 5) {
      if (wire === 2) tensor.int32Data.push(...packedVarints(value));
      else tensor.int32Data.push(value);
    } else if (field === 8) {
      tensor.name = value.toString("utf8");
    } else if (field === 9) {
      tensor.raw = value;
    }
  }
  return tensor;
}

function decodeAttribute(buf) {
  const attr = { name: "", ints: [] };
  for (const [field, wire, value] of fields(buf)) {
    if (field === 1) attr.name = value.toString("utf8");
    else if (field === 8) {
      if (wire === 2) attr.ints.push(...packedVarints(value));
      else attr.ints.push(value);
    }
  }
  return attr;
}

function decodeNode(buf) {
  const node = { inputs: [], outputs: [], attrs: [], name: "", op: "" };
  for (const [field, wire, value] of fields(buf)) {
    if (field === 1) node.inputs.push(value.toString("utf8"));
    else if (field === 2) node.outputs.push(value.toString("utf8"));
    else if (field === 3) node.name = value.toString("utf8");
    else if (field === 4) node.op = value.toString("utf8");
    else if (field === 5) node.attrs.push(decodeAttribute(value));
  }
  return node;
}

function parseOnnx(buf) {
  let graph = null;
  for (const [field, , value] of fields(buf)) {
    if (field === 7) graph = value;
  }
  if (!graph) throw new Error("ONNX model has no graph");
  const nodes = [];
  const initializers = new Map();
  for (const [field, , value] of fields(graph)) {
    if (field === 1) nodes.push(decodeNode(value));
    else if (field === 5) {
      const tensor = decodeTensor(value);
      initializers.set(tensor.name, tensor);
    }
  }
  return { nodes, initializers };
}

function tensorBytes(tensor) {
  if (tensor.raw) return tensor.raw;
  if (tensor.dataType === 1) {
    const buf = Buffer.alloc(tensor.floatData.length * 4);
    for (let i = 0; i < tensor.floatData.length; i++) buf.writeFloatLE(tensor.floatData[i], i * 4);
    return buf;
  }
  if (tensor.dataType === 2 || tensor.dataType === 3) {
    return Buffer.from(tensor.int32Data.map((value) => value & 0xff));
  }
  throw new Error(`tensor ${tensor.name} has no raw data`);
}

function expectTensor(initializers, name, dataType) {
  const tensor = initializers.get(name);
  if (!tensor) throw new Error(`missing initializer ${name}`);
  if (tensor.dataType !== dataType) throw new Error(`${name} data type ${tensor.dataType}, expected ${dataType}`);
  return tensorBytes(tensor);
}

function float32Scalar(initializers, name) {
  return expectTensor(initializers, name, 1).readFloatLE(0);
}

function uint8Scalar(initializers, name) {
  return expectTensor(initializers, name, 2)[0];
}

function transposeInt8(src, inDim, outDim) {
  const dst = Buffer.alloc(inDim * outDim);
  for (let out = 0; out < outDim; out++) {
    for (let k = 0; k < inDim; k++) {
      dst[out * inDim + k] = src[k * outDim + out];
    }
  }
  return dst;
}

function buildPackedModel(onnxPath) {
  const modelBytes = readFileSync(onnxPath);
  const sourceModelSha256 = createHash("sha256").update(modelBytes).digest("hex");
  const { nodes, initializers } = parseOnnx(modelBytes);
  const matmulWeight = new Map();
  for (const node of nodes) {
    if (node.op === "MatMulInteger") matmulWeight.set(node.name, node.inputs[1]);
  }
  const linear = (layer, nodePart, initializerPart) => {
    const nodeName = `/encoder/layer.${layer}/${nodePart}/MatMul_quant`;
    const weightName = matmulWeight.get(nodeName);
    if (!weightName) throw new Error(`missing MatMulInteger node ${nodeName}`);
    const base = weightName.replace(/_quantized$/, "");
    const quantized = initializers.get(weightName);
    if (!quantized) throw new Error(`missing quantized weight ${weightName}`);
    const [inDim, outDim] = quantized.dims;
    const transposed = transposeInt8(expectTensor(initializers, weightName, 3), inDim, outDim);
    const biasName = `encoder.layer.${layer}.${initializerPart}.bias`;
    const bias = expectTensor(initializers, biasName, 1);
    if (bias.length !== outDim * 4) throw new Error(`bias ${biasName} has ${bias.length} bytes`);
    return {
      weight: { dtype: "int8", shape: [outDim, inDim], bytes: transposed },
      scale: { dtype: "float32", shape: [outDim], bytes: expectTensor(initializers, `${base}_scale`, 1) },
      bias: { dtype: "float32", shape: [outDim], bytes: bias },
    };
  };

  const tensors = [];
  const add = (name, dtype, shape, bytes) => tensors.push({ name, dtype, shape, bytes });
  const addEmbedding = (label, weightName) => {
    const weight = initializers.get(weightName);
    if (!weight) throw new Error(`missing embedding ${weightName}`);
    const base = weightName.replace(/_quantized$/, "");
    add(`embeddings.${label}.weight`, "uint8", weight.dims, expectTensor(initializers, weightName, 2));
    add(`embeddings.${label}.scale`, "float32", [1], Buffer.from(new Float32Array([float32Scalar(initializers, `${base}_scale`)]).buffer));
    add(`embeddings.${label}.zero_point`, "uint8", [1], Buffer.from([uint8Scalar(initializers, `${base}_zero_point`)]));
  };
  addEmbedding("word", "embeddings.word_embeddings.weight_quantized");
  addEmbedding("position", "embeddings.position_embeddings.weight_quantized");
  addEmbedding("token_type", "embeddings.token_type_embeddings.weight_quantized");
  add("embeddings.layer_norm.weight", "float32", [HIDDEN], expectTensor(initializers, "embeddings.LayerNorm.weight", 1));
  add("embeddings.layer_norm.bias", "float32", [HIDDEN], expectTensor(initializers, "embeddings.LayerNorm.bias", 1));

  const parts = [
    ["query", "attention/self/query", "attention.self.query"],
    ["key", "attention/self/key", "attention.self.key"],
    ["value", "attention/self/value", "attention.self.value"],
    ["attn_output", "attention/output/dense", "attention.output.dense"],
    ["ff_up", "intermediate/dense", "intermediate.dense"],
    ["ff_down", "output/dense", "output.dense"],
  ];
  for (let layer = 0; layer < LAYERS; layer++) {
    for (const [label, nodePart, initPart] of parts) {
      const packed = linear(layer, nodePart, initPart);
      add(`layer.${layer}.${label}.weight`, packed.weight.dtype, packed.weight.shape, packed.weight.bytes);
      add(`layer.${layer}.${label}.scale`, packed.scale.dtype, packed.scale.shape, packed.scale.bytes);
      add(`layer.${layer}.${label}.bias`, packed.bias.dtype, packed.bias.shape, packed.bias.bytes);
    }
    for (const [label, initPart] of [["attn_ln", "attention.output.LayerNorm"], ["out_ln", "output.LayerNorm"]]) {
      add(`layer.${layer}.${label}.weight`, "float32", [HIDDEN], expectTensor(initializers, `encoder.layer.${layer}.${initPart}.weight`, 1));
      add(`layer.${layer}.${label}.bias`, "float32", [HIDDEN], expectTensor(initializers, `encoder.layer.${layer}.${initPart}.bias`, 1));
    }
  }

  let offset = 0;
  const directory = {};
  for (const tensor of tensors) {
    directory[tensor.name] = { dtype: tensor.dtype, shape: tensor.shape, offset, bytes: tensor.bytes.length };
    offset += tensor.bytes.length;
    while (offset % 4 !== 0) offset++;
  }
  const data = Buffer.alloc(offset);
  for (const tensor of tensors) {
    const entry = directory[tensor.name];
    tensor.bytes.copy(data, entry.offset);
  }
  const header = {
    format: FORMAT,
    modelId: "Xenova/all-MiniLM-L6-v2",
    dtype: "q8",
    hiddenSize: HIDDEN,
    intermediateSize: INTERMEDIATE,
    numLayers: LAYERS,
    numHeads: HEADS,
    headDim: HEAD_DIM,
    vocabularySize: VOCAB,
    maxPositionEmbeddings: MAX_POSITIONS,
    sourceModelSha256,
    tensors: directory,
  };
  const headerJson = Buffer.from(JSON.stringify(header), "utf8");
  const headerPadding = (4 - ((MAGIC.length + 4 + headerJson.length) % 4)) % 4;
  const headerBytes = Buffer.concat([headerJson, Buffer.alloc(headerPadding, 0x20)]);
  const prefix = Buffer.alloc(MAGIC.length + 4);
  MAGIC.copy(prefix, 0);
  prefix.writeUInt32LE(headerBytes.length, MAGIC.length);
  const asset = Buffer.concat([prefix, headerBytes, data]);
  return {
    asset,
    header,
    summary: {
      sourceModelBytes: modelBytes.length,
      sourceModelSha256,
      tensorCount: tensors.length,
      payloadBytes: offset,
      headerBytes: headerBytes.length,
      assetBytes: asset.length,
    },
  };
}

function buildVocabAsset(tokenizerPath) {
  const raw = readFileSync(tokenizerPath);
  const doc = JSON.parse(raw.toString("utf8"));
  const vocab = doc?.model?.vocab;
  if (!vocab || typeof vocab !== "object") throw new Error("tokenizer has no model.vocab");
  const tokens = new Array(Object.keys(vocab).length);
  for (const [token, id] of Object.entries(vocab)) {
    if (!Number.isInteger(id) || id < 0 || id >= tokens.length) throw new Error(`bad vocab id for ${token}`);
    tokens[id] = token;
  }
  if (tokens.some((token) => typeof token !== "string" || token.length === 0 || token.includes("\n"))) {
    throw new Error("vocab token missing or contains newline");
  }
  if (tokens.length !== VOCAB) throw new Error(`vocab has ${tokens.length} tokens, expected ${VOCAB}`);
  return {
    bytes: Buffer.from(`${tokens.join("\n")}\n`, "utf8"),
    sourceTokenizerSha256: createHash("sha256").update(raw).digest("hex"),
  };
}

function buildShallowHeadsAsset(modelPath) {
  const raw = readFileSync(modelPath);
  const doc = JSON.parse(raw.toString("utf8"));
  if (doc?.format !== "learned-tier-model-v1" || !doc.model) throw new Error("source model artifact is invalid");
  const { training: _training, ...model } = doc.model;
  const trimmed = {
    format: doc.format,
    createdAt: doc.createdAt,
    rubricVersion: doc.rubricVersion,
    modelId: doc.modelId,
    embeddingDim: doc.embeddingDim,
    featureMode: doc.featureMode,
    modelHash: doc.modelHash,
    policy: doc.policy,
    model,
  };
  return {
    bytes: Buffer.from(`${JSON.stringify(trimmed)}\n`, "utf8"),
    sourceModelSha256: createHash("sha256").update(raw).digest("hex"),
    modelHash: doc.modelHash,
  };
}

function compressAsset(buffer, quality) {
  return brotliCompressSync(buffer, {
    params: {
      [zlibConstants.BROTLI_PARAM_QUALITY]: quality,
      [zlibConstants.BROTLI_PARAM_SIZE_HINT]: buffer.length,
    },
  });
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (!key.startsWith("--")) throw new Error(`unexpected argument ${key}`);
    const value = argv[++i];
    if (!value) throw new Error(`missing value for ${key}`);
    args[key.slice(2)] = value;
  }
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  for (const required of ["onnx", "tokenizer", "out"]) {
    if (!args[required]) throw new Error(`--${required} is required`);
  }
  const quality = Number(args.quality ?? 9);
  if (!Number.isInteger(quality) || quality < 0 || quality > 11) throw new Error("--quality must be an integer in 0..11");
  const outDir = resolve(args.out);
  mkdirSync(outDir, { recursive: true });
  const model = buildPackedModel(resolve(args.onnx));
  const vocab = buildVocabAsset(resolve(args.tokenizer));
  const modelCompressed = compressAsset(model.asset, quality);
  const vocabCompressed = compressAsset(vocab.bytes, quality);
  const files = {
    "minilm-l6-v2-q8.bin.br": { bytes: modelCompressed, rawBytes: model.asset.length },
    "minilm-l6-v2-vocab.txt.br": { bytes: vocabCompressed, rawBytes: vocab.bytes.length },
  };
  let shallow = null;
  if (args.model) {
    shallow = buildShallowHeadsAsset(resolve(args.model));
    files["shallow-heads.json"] = { bytes: shallow.bytes, rawBytes: shallow.bytes.length };
  }
  const manifestAssets = {};
  for (const [name, file] of Object.entries(files)) {
    writeFileSync(join(outDir, name), file.bytes);
    manifestAssets[name] = {
      bytes: file.bytes.length,
      rawBytes: file.rawBytes,
      sha256: createHash("sha256").update(file.bytes).digest("hex"),
    };
  }
  const manifest = {
    format: FORMAT,
    modelId: model.header.modelId,
    dtype: model.header.dtype,
    sourceModelSha256: model.summary.sourceModelSha256,
    sourceTokenizerSha256: vocab.sourceTokenizerSha256,
    ...(shallow ? { sourceShallowHeadsSha256: shallow.sourceModelSha256, shallowHeadsModelHash: shallow.modelHash } : {}),
    compression: { codec: "brotli", quality },
    assets: manifestAssets,
    model: model.summary,
  };
  writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify(manifest, null, 2));
}
