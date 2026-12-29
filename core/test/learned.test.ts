import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  buildLeafEvidence,
  createLearnedDraftLabeller,
  createMinilmTokenizer,
  LEAF_SPECS,
  loadMinilmModel,
  MinilmEncoder,
  parseShallowHeadsArtifact,
  rankMissingLeaves,
  TARGET_SENTENCE_FLOOR_RATIO,
} from "../src/learned";
import { DEEP_PROMPT_EXAMPLES } from "../src/deepExamples";
import { countLeaves, deriveTops } from "../src/rubric";
import type { RubricLabels } from "../src/types";

const assetsDir = fileURLToPath(new URL("../../assets/learned-tier/", import.meta.url));
const fixturesDir = fileURLToPath(new URL("./fixtures/", import.meta.url));

const manifest = JSON.parse(readFileSync(`${assetsDir}manifest.json`, "utf8")) as {
  assets: Record<string, { bytes: number; rawBytes: number; sha256: string }>;
  sourceModelSha256: string;
  shallowHeadsModelHash: string;
};
const modelBytes = brotliDecompressSync(readFileSync(`${assetsDir}minilm-l6-v2-q8.bin.br`));
const vocabText = brotliDecompressSync(readFileSync(`${assetsDir}minilm-l6-v2-vocab.txt.br`)).toString("utf8");
const model = loadMinilmModel(modelBytes);
const tokenizer = createMinilmTokenizer(vocabText);
const encoder = new MinilmEncoder(model);
const artifactText = readFileSync(`${assetsDir}shallow-heads.json`, "utf8");
const { artifact } = parseShallowHeadsArtifact(artifactText);

function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / Math.sqrt(na * nb);
}

function maxAbsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}

describe("self-contained MiniLM assets", () => {
  it("match the manifest hashes and stay within the thin asset budget", () => {
    let total = 0;
    for (const [name, expected] of Object.entries(manifest.assets)) {
      const bytes = readFileSync(`${assetsDir}${name}`);
      expect(bytes.length).toBe(expected.bytes);
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(expected.sha256);
      total += expected.bytes;
    }
    expect(total).toBeLessThan(16_500_000);
    expect(manifest.assets["minilm-l6-v2-q8.bin.br"].rawBytes).toBe(22_753_604);
    expect(manifest.sourceModelSha256).toBe("afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1");
    expect(manifest.shallowHeadsModelHash).toBe("b1cb5eb0d71cf4afe709f344b3cf743e6c7644301bf9e1cc3384054f81a426d3");
  });

  it("loads the 49-head runtime model from the trimmed artifact", () => {
    expect(artifact.model.weights.length).toBe(49 * 384);
    expect(artifact.model.biases.length).toBe(49);
    expect(artifact.modelHash).toBe("b1cb5eb0d71cf4afe709f344b3cf743e6c7644301bf9e1cc3384054f81a426d3");
    expect(artifact.policy.leafThreshold).toBe(0.65);
    expect(JSON.parse(artifactText).model.training).toBeUndefined();
    expect(JSON.parse(artifactText).corpus).toBeUndefined();
  });

  it("renames the consequents leaf in the rubric and artifact without changing head layout", () => {
    const oldKey = "consequents::Named cross-component consequence";
    const newKey = "consequents::Related feature interaction";
    expect(LEAF_SPECS.some((spec) => spec.key === oldKey || spec.label === "Named cross-component consequence")).toBe(false);
    expect(LEAF_SPECS.find((spec) => spec.key === newKey)).toMatchObject({
      detail: "consequents",
      label: "Related feature interaction",
    });
    const doc = JSON.parse(artifactText) as {
      rubricVersion: string;
      policy: { leafThresholds: Record<string, number> };
      model: { rubricVersion: string; headKeys: string[]; leaves: Array<{ key: string; label: string; detail: string }> };
    };
    expect(doc.rubricVersion).toBe("v4");
    expect(doc.model.rubricVersion).toBe("v4");
    expect(doc.policy.leafThresholds[newKey]).toBe(0.7);
    expect(doc.policy.leafThresholds[oldKey]).toBeUndefined();
    expect(doc.model.headKeys).toContain(`leaf::${newKey}`);
    expect(doc.model.headKeys).not.toContain(`leaf::${oldKey}`);
    expect(doc.model.leaves.find((leaf) => leaf.key === newKey)).toMatchObject({
      label: "Related feature interaction",
      detail: "consequents",
    });
  });

  it("counts Related feature interaction like the renamed consequents leaf", () => {
    const base: RubricLabels = {
      systemContext: [],
      taskContext: [],
      functional: [],
      nonFunctional: [],
      target: [],
      consequents: [],
      successCriterions: [],
    };
    const renamed: RubricLabels = {
      ...base,
      consequents: ["Related feature interaction", "Work order", "Rollback or migration path"],
    };
    const old: RubricLabels = {
      ...base,
      consequents: ["Named cross-component consequence", "Work order", "Rollback or migration path"],
    };
    expect(countLeaves(renamed).details.consequents).toBe(3);
    expect(countLeaves(old).details.consequents).toBe(2);
    expect(deriveTops(renamed).changeReq).toBe(deriveTops(old).changeReq);
    expect(deriveTops(renamed).changeReq).toBe(10);
  });
});

describe("WordPiece tokenizer parity", () => {
  const reference = JSON.parse(readFileSync(`${fixturesDir}minilm-tokenizer-reference.json`, "utf8")) as Record<string, number[]>;
  it("matches the reference token ids for edge cases", () => {
    for (const [text, expected] of Object.entries(reference)) {
      expect(tokenizer.tokenize(text)).toEqual(expected);
    }
  });
});

describe("MiniLM q8 forward pass parity", () => {
  const reference = JSON.parse(readFileSync(`${fixturesDir}minilm-reference.json`, "utf8")) as {
    cases: Array<{ text: string; ids: number[]; embedding: number[] }>;
  };
  it("matches token ids and embeddings within the int8 rounding envelope", () => {
    for (const item of reference.cases) {
      expect(tokenizer.tokenize(item.text)).toEqual(item.ids);
      const embedding = encoder.encodeText(item.text, tokenizer);
      expect(embedding.length).toBe(384);
      const similarity = cosine(embedding, item.embedding);
      expect(similarity).toBeGreaterThan(0.995);
      expect(maxAbsDiff(embedding, item.embedding)).toBeLessThan(0.02);
      if (item.text === "hello world" || item.text.startsWith("Café")) {
        expect(maxAbsDiff(embedding, item.embedding)).toBeLessThan(1e-6);
      }
    }
  });
});

describe("learned-tier draft labeller", () => {
  const text = "Fix the product search on the Bean & Leaf shop page. Search product names and SKUs (article numbers such as SKU-4471), never product descriptions. Make matching accent-insensitive so \"cafe\" finds Café Crème Beans and \"creme\" finds both Crème products. Keep results sorted by popularity. When nothing matches, show \"No products match '<query>'\" with the query the user typed, and a \"Clear search\" button that clears the input and restores the full list.";

  it("produces the ratified map, caches part vectors and disposes cleanly", () => {
    const labeller = createLearnedDraftLabeller({ encoder, tokenizer, artifact, engine: { includeLeafScores: true } });
    const map = labeller.analyzeDraft(text);
    expect(map.labeller).toBe("learned-shallow-heads");
    expect(map.fallbackUsed).toBe(false);
    expect(map.parts.length).toBe(5);
    expect(map.parts.every((part) => Object.keys(part.leafScores ?? {}).length === 40)).toBe(true);
    expect(map.labels).toEqual({
      systemContext: ["Affected area"],
      taskContext: [],
      functional: ["Capability", "Input-output contract", "Failure or exception behaviour"],
      nonFunctional: [],
      target: [],
      consequents: [],
      successCriterions: ["Conditional behaviour with result"],
    });
    expect(map.tops).toEqual({ context: 10, changeReq: 10, successCriterions: 15 });
    expect(map.score).toBe(56);
    expect(map.evidence.length).toBe(6);
    const leafEvidence = buildLeafEvidence(map, labeller.policy);
    expect(leafEvidence).toHaveLength(40);
    expect(leafEvidence.find((row) => row.leaf === "Affected area")).toMatchObject({
      present: true,
      detail: "systemContext",
    });
    expect(leafEvidence.find((row) => row.leaf === "Affected area")?.parts.length).toBe(1);
    const firstConditional = map.missing.findIndex((item) => item.conditional);
    expect(firstConditional).toBeGreaterThan(0);
    expect(map.missing.slice(firstConditional).every((item) => item.conditional)).toBe(true);
    expect(map.missing.some((item) => item.detail === "nonFunctional")).toBe(true);
    expect(map.missing.some((item) => item.targetSentences.length > 0)).toBe(true);
    for (const item of map.missing) {
      for (const sentence of item.targetSentences) {
        expect(map.parts.some((part) => part.text === sentence)).toBe(true);
      }
    }
    const insensitive = map.parts[2].text;
    const sharedBy = map.missing.filter((item) => item.targetSentences.includes(insensitive));
    expect(sharedBy.length).toBeGreaterThan(1);
    expect(sharedBy.map((item) => item.leaf)).toEqual(
      expect.arrayContaining(["Decision settled or delegated", "Priority among asks", "Rollback or migration path"]),
    );
    for (const item of map.missing) {
      const spec = `${item.detail}::${item.leaf}`;
      for (const sentence of item.targetSentences) {
        const part = map.parts.find((candidate) => candidate.text === sentence)!;
        const score = part.leafScores?.[spec];
        expect(score).toBeDefined();
        expect(score!.gatedProb).toBeGreaterThanOrEqual(score!.threshold * TARGET_SENTENCE_FLOOR_RATIO);
        expect(score!.present).toBe(false);
      }
    }
    const span = map.evidence[0].span;
    expect(text.slice(span.start, span.end)).toBe(map.parts[0].text);

    const second = labeller.analyzeDraft(text);
    expect(second.labels).toEqual(map.labels);
    const stats = labeller.stats();
    expect(stats.partCacheHits).toBe(5);
    expect(stats.partEmbeddingsCreated).toBe(5);
    expect(stats.partsScored).toBe(10);
    expect(stats.retainedPartVectors).toBe(5);
    labeller.dispose();
    const disposed = labeller.stats();
    expect(disposed.disposed).toBe(true);
    expect(disposed.retainedPartVectors).toBe(0);
    expect(disposed.retainedModelParameters).toBe(0);
    expect(() => labeller.analyzeDraft(text)).toThrow(/disposed/);
  });

  it("matches the quick score and ranked queue in the deep prompt examples", () => {
    const labeller = createLearnedDraftLabeller({ encoder, tokenizer, artifact });
    try {
      for (const example of DEEP_PROMPT_EXAMPLES) {
        const map = labeller.analyzeDraft(example.draft);
        expect(example.quickScore).toEqual({
          context: map.tops.context,
          changeReq: map.tops.changeReq,
          successCriterions: map.tops.successCriterions,
          score: map.score,
        });
        expect(example.missingLeafAttributes).toEqual(map.missing.map((item) => ({
          detail: item.detail,
          leaf: item.leaf,
          sentences: item.targetSentences,
        })));
        expect(example.manifest.sources.find((source) => source.source === "draft")?.tokens).toBe(Math.ceil(example.draft.length / 4));
      }
    } finally {
      labeller.dispose();
    }
  });

  it("ranks non-conditional leaves before conditional and nonFunctional leaves with a dynamic top factor", () => {
    const labels: RubricLabels = {
      systemContext: [],
      taskContext: [],
      functional: ["Capability", "Input-output contract"],
      nonFunctional: [],
      target: ["Surface", "What changes there"],
      consequents: ["Work order"],
      successCriterions: ["Named test or check"],
    };
    const tops = deriveTops(labels);
    expect(tops).toEqual({ context: 0, changeReq: 20, successCriterions: 20 });
    const details = countLeaves(labels).details;
    const sentences = new Map([["systemContext::Affected area", ["Fix the search on the page."]]]);
    const ranked = rankMissingLeaves(labels, details, tops, ["systemContext", "taskContext", "functional", "nonFunctional", "target", "consequents", "successCriterions"], { targetSentences: sentences });
    expect(ranked[0]).toMatchObject({
      detail: "systemContext",
      leaf: "Affected area",
      conditional: false,
      counterfactualFloor: 0.4,
      targetSentences: ["Fix the search on the page."],
    });
    const firstConditional = ranked.findIndex((item) => item.conditional);
    expect(firstConditional).toBeGreaterThan(0);
    expect(ranked.slice(firstConditional).every((item) => item.conditional)).toBe(true);
    expect(ranked.some((item) => item.detail === "nonFunctional" && item.top === null)).toBe(true);
    expect(ranked.map((item) => item.rank)).toEqual(ranked.map((_, index) => index + 1));
  });

  it("keeps the extension runtime free of external model dependencies", () => {
    const extensionPackage = JSON.parse(readFileSync(new URL("../../extension/package.json", import.meta.url), "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const forbidden = ["@huggingface/transformers", "@huggingface/tokenizers", "onnxruntime-node", "onnxruntime-web", "onnxruntime-common", "sharp"];
    for (const name of forbidden) expect(extensionPackage.dependencies?.[name]).toBeUndefined();
    expect(model.header.tensors["layer.0.ff_up.weight"].bytes).toBe(384 * 1536);
  });
});
