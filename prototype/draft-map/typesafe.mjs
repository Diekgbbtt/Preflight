// Throwaway TypeSafe provider for the draft-map prototype.
// One POST /v1/systemone request with 40 leaf Noul questions per draft.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_LEAVES, LABEL_KEYS, LEAF_BUCKETS, RUBRIC_VERSION, leafKey } from "./draft-map.mjs";

export const MODEL_ID = "jev-1.16.0";
export const ENDPOINT = "https://api.typesafe.ai/v1/systemone";
export const QUESTION_SET_VERSION = "leaf-noul-v1";
export const APPLICABILITY_QUESTION_SET_VERSION = "leaf-applicability-noul-v1";
export const KEY_ENV = "API_KEY_TYPESAFE";
export const DEFAULT_TIMEOUT_MS = 30000;
const EXPECTED_LEAF_COUNT = 40;
const EXPECTED_APPLICABILITY_COUNT = 7;

const APPLICABILITY_SPECS = {
  systemContext: {
    definition: "The change has a system context: the product or system area, source of truth, workflow position, platform fact, scale fact or project term that frames it.",
    trueWhat: "The draft frames the change in a product, system, workflow, platform, scale or project-specific vocabulary, or such framing is needed to understand the change.",
    falseWhat: "The change is a bare generic wish with no product, system, workflow, platform, scale or vocabulary context at all.",
    notFor: "A leaf attribute from another detail, or a specific requirement that does not frame the system around the task.",
  },
  taskContext: {
    definition: "The change has a task footing: existing behaviour or parts, a contextual invariant, observed problem evidence, a stated assumption or a negative requirement.",
    trueWhat: "The draft touches existing behaviour or parts, or the change depends on an invariant, problem evidence, an assumption or a non-goal.",
    falseWhat: "The change is a wholly new isolated capability with no existing behaviour, invariant, evidence, assumption or non-goal relevant to it.",
    notFor: "A different detail, or a general wish without any existing task footing.",
  },
  functional: {
    definition: "The change has functional content: an observable capability or behaviour, beneficiary, input-output contract, worked example, precedence rule or failure behaviour.",
    trueWhat: "The draft asks for something the user or system must be able to do or observe, including a behaviour contract, example, precedence rule or failure handling.",
    falseWhat: "The draft only names a place to edit, a refactor, a rename or a quality concern with no capability or behaviour content.",
    notFor: "A different detail, or a generic wish without a stated capability.",
  },
  nonFunctional: {
    definition: "The change has quality-attribute content: performance, security, privacy or safety, accessibility, usability, compatibility, consistency, scalability, resource cost or observability.",
    trueWhat: "The change involves or should respect a quality attribute such as performance, security, accessibility, usability, compatibility, consistency, scalability, cost or monitoring.",
    falseWhat: "The change is purely functional with no quality attribute or quality constraint applicable to it.",
    notFor: "A different detail, or a feature capability with no quality attribute.",
  },
  target: {
    definition: "The change has a target: a surface where it lives, what changes there, an integration point or new-code bound, enumerated places or a disambiguated reference.",
    trueWhat: "The draft names or implies a place the change lives, such as a product surface, component, file, function, endpoint or set of places.",
    falseWhat: "The change is a pure wish with no place or surface for the change at all.",
    notFor: "A different detail, or a quality or proof requirement without a place to change.",
  },
  consequents: {
    definition: "The change has footprint beyond the feature: a named cross-component consequence, a settled or delegated decision, a work order, rollback or migration, priority among asks or agent conduct.",
    trueWhat: "The change involves cross-component effects, a decision left to the agent, an order of work, rollback or migration, priority among asks or conduct rules.",
    falseWhat: "The change is a self-contained single-point edit with none of those effects, decisions, ordering, migration, priority or conduct concerns.",
    notFor: "A different detail, or a prerequisite for the feature itself.",
  },
  successCriterions: {
    definition: "The change has proof content: a named test or check, an outcome statement or a conditional behaviour with its expected result.",
    trueWhat: "The change can be proved complete by a named test or check, an observable outcome or threshold, or an edge case with its expected result.",
    falseWhat: "The change has no observable completion proof, such as a purely cosmetic or exploratory request.",
    notFor: "A different detail, or a capability statement that states no proof of completion.",
  },
};

function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

export function questionKey(leaf) {
  return `leaf__${leaf.detail}__${slug(leaf.label)}`;
}

export function applicabilityKey(bucket) {
  return `applicability__${bucket}`;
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

export function buildApplicabilityQuestion(bucket) {
  const spec = APPLICABILITY_SPECS[bucket];
  const bucketSpec = LEAF_BUCKETS.find((item) => item.bucket === bucket);
  if (!spec || !bucketSpec) throw new Error(`unknown applicability bucket ${bucket}`);
  return {
    type: "noul",
    instructions: {
      question: `Does the change in \`draft.text\` require the \`${bucket}\` detail described in \`detail\`?`,
      inspect: "`draft.text`",
      detail: {
        id: bucket,
        gloss: bucketSpec.leaves[0]?.detailGloss ?? bucket,
        definition: spec.definition,
        leaves: bucketSpec.leaves.map((leaf) => leaf.label),
      },
    },
    criteria: {
      true: {
        what: spec.trueWhat,
      },
      false: {
        what: spec.falseWhat,
        not_for: spec.notFor,
      },
    },
  };
}

export function buildApplicabilityQuestions() {
  const questions = {};
  for (const bucket of LABEL_KEYS) {
    const key = applicabilityKey(bucket);
    if (!APPLICABILITY_SPECS[bucket]) throw new Error(`missing applicability spec for ${bucket}`);
    questions[key] = buildApplicabilityQuestion(bucket);
  }
  if (Object.keys(questions).length !== EXPECTED_APPLICABILITY_COUNT) {
    throw new Error(`expected ${EXPECTED_APPLICABILITY_COUNT} applicability questions, got ${Object.keys(questions).length}`);
  }
  return questions;
}

export function buildQuestions({ leaves = ALL_LEAVES, includeApplicability = false } = {}) {
  return includeApplicability
    ? { ...buildLeafQuestions(leaves), ...buildApplicabilityQuestions() }
    : buildLeafQuestions(leaves);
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
  const includeApplicability = options.includeApplicability === true;
  const leaves = options.leaves ?? ALL_LEAVES;
  const questions = buildQuestions({ leaves, includeApplicability });
  const questionSetVersion = includeApplicability ? APPLICABILITY_QUESTION_SET_VERSION : QUESTION_SET_VERSION;
  const questionSetHash = hashQuestions(questions);
  const expectedLeaves = leaves.map((leaf) => ({ qid: questionKey(leaf), key: leafKey(leaf) }));
  const expectedApplicability = includeApplicability
    ? LABEL_KEYS.map((bucket) => ({ qid: applicabilityKey(bucket), key: bucket }))
    : [];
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
      for (const { qid, key } of expectedLeaves) {
        const answer = data.answers[qid];
        if (!answer || answer.type !== "noul" || typeof answer.noul !== "number" || !Number.isFinite(answer.noul) || answer.noul < 0 || answer.noul > 1) {
          throw new Error(`TypeSafe response invalid for question ${qid}`);
        }
        probabilities[key] = answer.noul;
      }
      const applicability = {};
      for (const { qid, key } of expectedApplicability) {
        const answer = data.answers[qid];
        if (!answer || answer.type !== "noul" || typeof answer.noul !== "number" || !Number.isFinite(answer.noul) || answer.noul < 0 || answer.noul > 1) {
          throw new Error(`TypeSafe response invalid for question ${qid}`);
        }
        applicability[key] = answer.noul;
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
        questionSetVersion,
        questionSetHash,
        probabilities,
        applicability: includeApplicability ? applicability : null,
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
    questionSetVersion,
    questionSetHash,
    classify,
    dispose,
    stats: snapshotStats,
  };
}
