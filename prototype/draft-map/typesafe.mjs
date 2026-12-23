// Throwaway TypeSafe provider for the draft-map prototype.
// One POST /v1/systemone request with 40 leaf Noul questions per draft.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_LEAVES, RUBRIC_VERSION, leafKey } from "./draft-map.mjs";

export const MODEL_ID = "jev-1.16.0";
export const ENDPOINT = "https://api.typesafe.ai/v1/systemone";
export const QUESTION_SET_VERSION = "leaf-noul-v1";
export const KEY_ENV = "API_KEY_TYPESAFE";
export const DEFAULT_TIMEOUT_MS = 30000;
const EXPECTED_LEAF_COUNT = 40;

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function questionKey(leaf) {
  return `leaf__${leaf.detail}__${slug(leaf.label)}`;
}

function sentence(text) {
  const value = String(text ?? "").trim();
  if (!value) return "";
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

export function buildLeafQuestion(leaf) {
  const definition = sentence(leaf.definition);
  const leafSpec = {
    id: `${leaf.detail}.${slug(leaf.label)}`,
    detail: leaf.detail,
    detailGloss: leaf.detailGloss,
    label: leaf.label,
    definition: leaf.definition,
    ...(leaf.synonyms?.length ? { synonyms: leaf.synonyms } : {}),
  };
  const falseCriteria = {
    what: `The draft does not state this attribute: ${definition}`,
    not_for: "A different leaf attribute, or a generic wish without this attribute's content.",
  };
  if (leaf.ambiguousCounterpart) {
    falseCriteria.ambiguous_words_alone = `Words such as "${leaf.ambiguousCounterpart}" alone do not establish this attribute.`;
  }
  return {
    type: "noul",
    instructions: {
      question: "Does `draft.text` state the leaf attribute described in `leaf`?",
      inspect: "`draft.text`",
      leaf: leafSpec,
    },
    criteria: {
      true: {
        what: definition,
      },
      false: falseCriteria,
    },
  };
}

export function buildLeafQuestions(leaves = ALL_LEAVES) {
  if (leaves.length !== EXPECTED_LEAF_COUNT) {
    throw new Error(`expected ${EXPECTED_LEAF_COUNT} leaves, got ${leaves.length}`);
  }
  const questions = {};
  for (const leaf of leaves) {
    const key = questionKey(leaf);
    if (questions[key]) throw new Error(`duplicate question key ${key}`);
    questions[key] = buildLeafQuestion(leaf);
  }
  return questions;
}

export function hashQuestions(questions) {
  return createHash("sha256").update(JSON.stringify(questions), "utf8").digest("hex");
}

export function buildRequest(text, { model = MODEL_ID, questions = buildLeafQuestions() } = {}) {
  return {
    model,
    state: {
      draft: {
        rubricVersion: RUBRIC_VERSION,
        text: String(text ?? ""),
      },
    },
    questions,
  };
}

function parseEnvFile(path) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = /^(?:export\s+)?API_KEY_TYPESAFE\s*=\s*(.*)$/.exec(trimmed);
    if (!match) continue;
    let value = match[1].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    return value.trim();
  }
  return null;
}

export function loadApiKey({ env = process.env, envFilePath } = {}) {
  const direct = String(env[KEY_ENV] ?? "").trim();
  if (direct) return direct;
  const candidates = [envFilePath, env.TYPESAFE_ENV_FILE].filter(Boolean);
  if (!envFilePath) {
    const here = dirname(fileURLToPath(import.meta.url));
    candidates.push(resolve(here, "../../.env"), resolve(here, ".env"));
  }
  for (const path of [...new Set(candidates)]) {
    if (!existsSync(path)) continue;
    const value = parseEnvFile(path);
    if (value) return value;
  }
  throw new Error(`${KEY_ENV} not found in the environment or .env file`);
}

export function createTypeSafeProvider(options = {}) {
  const model = options.model ?? MODEL_ID;
  const endpoint = options.endpoint ?? ENDPOINT;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const keyValue = options.apiKey ?? loadApiKey({ envFilePath: options.envFilePath });
  if (typeof fetchImpl !== "function") throw new Error("fetch is unavailable");
  const leaves = options.leaves ?? ALL_LEAVES;
  const questions = buildLeafQuestions(leaves);
  const questionSetHash = hashQuestions(questions);
  const expected = leaves.map((leaf) => ({ qid: questionKey(leaf), key: leafKey(leaf) }));
  const stats = { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, totalLatencyMs: 0 };
  let disposed = false;

  async function classify(text) {
    if (disposed) throw new Error("TypeSafe provider disposed");
    stats.calls++;
    const started = Date.now();
    try {
      const body = JSON.stringify(buildRequest(text, { model, questions }));
      let response;
      try {
        response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${keyValue}`,
            "Content-Type": "application/json",
          },
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        throw new Error(`TypeSafe request failed: ${error?.name ?? "network error"}`);
      }
      if (!response.ok) {
        let preview = "";
        try {
          preview = (await response.text()).replace(/\s+/g, " ").slice(0, 300);
        } catch { /* body unavailable */ }
        throw new Error(`TypeSafe request failed: HTTP ${response.status}${preview ? `: ${preview}` : ""}`);
      }
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("TypeSafe response was not valid JSON");
      }
      if (data?.model !== model) {
        throw new Error(`TypeSafe model mismatch: expected ${model}, got ${String(data?.model)}`);
      }
      if (!data.answers || typeof data.answers !== "object") {
        throw new Error("TypeSafe response has no answers object");
      }
      const probabilities = {};
      for (const { qid, key } of expected) {
        const answer = data.answers[qid];
        if (!answer || answer.type !== "noul" || typeof answer.noul !== "number" || !Number.isFinite(answer.noul) || answer.noul < 0 || answer.noul > 1) {
          throw new Error(`TypeSafe response invalid for question ${qid}`);
        }
        probabilities[key] = answer.noul;
      }
      const latencyMs = Date.now() - started;
      const usage = {
        input_tokens: Number(data.usage?.input_tokens ?? 0),
        output_tokens: Number(data.usage?.output_tokens ?? 0),
      };
      stats.inputTokens += usage.input_tokens;
      stats.outputTokens += usage.output_tokens;
      stats.totalLatencyMs += latencyMs;
      return {
        model: data.model,
        questionSetVersion: QUESTION_SET_VERSION,
        questionSetHash,
        probabilities,
        usage,
        latencyMs,
      };
    } catch (error) {
      stats.failures++;
      throw error;
    }
  }

  function dispose() {
    disposed = true;
  }

  function snapshotStats() {
    return { ...stats, disposed };
  }

  return {
    modelId: model,
    questionSetVersion: QUESTION_SET_VERSION,
    questionSetHash,
    classify,
    dispose,
    stats: snapshotStats,
  };
}
