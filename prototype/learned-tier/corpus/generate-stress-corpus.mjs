// Deterministic realistic stress-corpus generator.
// Produces two held-out splits (dev and confirm) with new domains and new prompt
// phrasings that do not reuse the v2 training templates.
// Run from the repository root:
//   node prototype/learned-tier/corpus/generate-stress-corpus.mjs
// Writes prototype/learned-tier/eval/fixtures/stress-prompts.json.
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES } from "../../rule-tier/rubric.mjs";
import {
  STRESS_DEV_DOMAIN_IDS, STRESS_CONFIRM_DOMAIN_IDS, STRESS_DOMAIN_BY_ID, STRESS_DOMAIN_OBJECTS,
} from "./stress-domains.mjs";
import {
  STRESS_DEV_LEAF_FRAMES, STRESS_CONFIRM_LEAF_FRAMES,
  STRESS_DEV_DIRECTIVES, STRESS_CONFIRM_DIRECTIVES,
  STRESS_DEV_SCENARIOS, STRESS_CONFIRM_SCENARIOS,
  STRESS_DEV_BRIEFS, STRESS_CONFIRM_BRIEFS,
  STRESS_DEV_VAGUE_BASES, STRESS_CONFIRM_VAGUE_BASES, STRESS_VAGUE_TAILS,
} from "./stress-templates.mjs";
import {
  LEAF_FRAMES, DIRECTIVE_FRAMES, SCENARIO_DRAFTS, VAGUE_BASES, VAGUE_TAILS,
} from "./templates.mjs";
import {
  screenRow, buildRowProvenance, CONSENT_VERSION, CORPUS_SOURCE_VERSION,
} from "./consent.mjs";
import { loadReferencePieces, leakMatch, tokenKey, tokenSet, jaccard, normalize } from "./leakage-guard.mjs";
import { assertV4TemplateLabels } from "./v4-label-guard.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const OUT = resolve(HERE, "../eval/fixtures/stress-prompts.json");
const V2_CORPUS = resolve(HERE, "../eval/fixtures/part-corpus.json");
const LEAF_ORDER = new Map(ALL_LEAVES.map((leaf, i) => [leaf.label, i]));
const ALL_LABEL_SET = new Set(ALL_LEAVES.map((leaf) => leaf.label));

const roundCount = (n, i) => {
  const raw = Math.round(n * (1 + ((i % 7) - 3) * 0.11));
  if (raw >= 1000000) return `${(raw / 1000000).toFixed(1)} million`;
  if (raw >= 10000) return raw.toLocaleString("en-US");
  return String(raw);
};

function contextFor(domain, index, variant, tplIndex) {
  const pick = (arr, salt = 0) => arr[Math.abs(index + variant + tplIndex + salt) % arr.length];
  const fields = domain.fields;
  const countBase = domain.baseCount * (1 + ((index + variant) % 4) * 0.5);
  const ms = domain.ms + ((index * 13 + variant * 17) % 9) * 10;
  const objects = STRESS_DOMAIN_OBJECTS[domain.id] ?? [domain.entity];
  const thing = pick(objects, 1);
  return {
    product: domain.product,
    area: pick(domain.areas, 0),
    area2: pick(domain.areas, 1),
    surface: pick(domain.surfaces, 1),
    surface2: pick(domain.surfaces, 2),
    surfacePath: pick(domain.surfacePaths, 0),
    surfacePath2: pick(domain.surfacePaths, 1),
    component: pick(domain.components, 0),
    component2: pick(domain.components, 1),
    componentPath: pick(domain.componentPaths, 2),
    componentPath2: pick(domain.componentPaths, 3),
    helper: pick(domain.helpers, 0),
    helperPath: pick(domain.helperPaths, 0),
    endpoint: pick(domain.endpoints, 0),
    entity: domain.entity,
    entities: domain.entities,
    fields: fields.slice(0, 2).join(" and "),
    field: pick(fields, 1),
    field2: pick(fields, 2),
    role: pick(domain.roles, 0),
    role2: pick(domain.roles, 1),
    capability: pick(domain.capabilities, 2),
    capability2: pick(domain.capabilities, 3),
    store: domain.store,
    framework: domain.framework,
    runtime: domain.runtime,
    browser: domain.browser,
    browser2: domain.browser2,
    device: domain.device,
    nodeVersion: domain.nodeVersion,
    control: domain.control,
    event: domain.event,
    doc: pick(domain.docNames, 0),
    term: pick(domain.terms, 0),
    query: domain.query,
    sample: domain.sample,
    ticket: String(200 + ((index * 31 + variant * 17 + tplIndex * 7) % 7000)),
    path: pick(domain.componentPaths, 1),
    path2: pick(domain.surfacePaths, 2),
    line: String(10 + ((index * 7 + variant * 3 + tplIndex) % 280)),
    count: roundCount(countBase, index + variant),
    threshold: String(5 + ((index + variant) % 5) * 5),
    ms: String(ms),
    ms2: String(ms + 30),
    words: String([30, 40, 60, 80][((index + variant) % 4)]),
    rows: String([20, 50, 100, 200][((index + variant) % 4)]),
    chars: String([80, 120, 160, 200][((index + variant) % 4)]),
    tokens: String([200, 400, 800, 1200][((index + variant) % 4)]),
    dollars: String([2, 5, 10, 25][((index + variant) % 4)]),
    mb: String([2, 5, 10, 25][((index + variant) % 4)]),
    percent: String([40, 50, 60, 70][((index + variant) % 4)]),
    minutes: String([5, 10, 15, 30][((index + variant) % 4)]),
    calls: String([5, 10, 20, 50][((index + variant) % 4)]),
    thing,
    thingA: `${/^[aeiou]/i.test(thing) ? "an" : "a"} ${thing}`,
  };
}

function fill(template, ctx) {
  const missing = [];
  const text = template.replace(/\{(\w+)\}/g, (_, key) => {
    if (ctx[key] === undefined) {
      missing.push(key);
      return `{${key}}`;
    }
    return String(ctx[key]);
  });
  if (missing.length) throw new Error(`missing slots ${missing.join(", ")} in template: ${template}`);
  return text;
}

function canonicalLabels(labels, allowEmpty = false) {
  if (!Array.isArray(labels) || (!allowEmpty && labels.length === 0)) throw new Error("row has no labels");
  for (const label of labels) {
    if (!ALL_LABEL_SET.has(label)) throw new Error(`unknown canonical leaf: ${label}`);
  }
  return [...new Set(labels)].sort((a, b) => (LEAF_ORDER.get(a) ?? 999) - (LEAF_ORDER.get(b) ?? 999));
}

const seenTexts = new Map();
function makeRow(id, text, labels, extra) {
  let clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new Error(`empty text for ${id}`);
  let key = normalize(clean);
  if (seenTexts.has(key)) {
    // Qualify shared slot values with the product name (a bare product name does
    // not add a leaf under the label guide) before treating the row as a duplicate.
    const product = extra.product;
    if (product && !clean.toLowerCase().includes(String(product).toLowerCase())) {
      const qualified = clean.endsWith(".") ? `${clean.slice(0, -1)} in ${product}.` : `${clean} in ${product}`;
      if (!seenTexts.has(normalize(qualified))) {
        clean = qualified;
        key = normalize(clean);
      }
    }
    if (seenTexts.has(key)) return null;
  }
  seenTexts.set(key, id);
  const row = {
    id,
    text: clean,
    domain: extra.domain,
    split: extra.split,
    leaves: canonicalLabels(labels, extra.origin === "stress-vague-negative"),
    origin: extra.origin,
    draftId: extra.draftId ?? null,
    partIndex: extra.partIndex ?? null,
    provenance: buildRowProvenance({
      origin: extra.origin,
      templateId: extra.templateId,
      domain: extra.domain,
      split: extra.split,
    }),
  };
  const screened = screenRow(row);
  if (!screened.ok) throw new Error(`row ${id} failed screen: ${screened.issues.join("; ")}`);
  return row;
}

function validateFrames(leafFrames, label) {
  let count = 0;
  for (const leaf of ALL_LEAVES.map((l) => l.label)) {
    const frames = leafFrames[leaf];
    if (!Array.isArray(frames) || frames.length < 2) throw new Error(`${label}: leaf ${leaf} needs at least 2 frames`);
    for (const frame of frames) {
      canonicalLabels(frame.labels);
      count++;
    }
  }
  const extra = Object.keys(leafFrames).filter((k) => !ALL_LABEL_SET.has(k));
  if (extra.length) throw new Error(`${label}: unknown leaf frame keys: ${extra.join(", ")}`);
  return count;
}

function generateSplit(split, domainIds, leafFrames, directives, scenarios, briefs, vagueBases) {
  const domains = domainIds.map((id) => STRESS_DOMAIN_BY_ID.get(id));
  const rows = [];

  // 1. Leaf-focused novel frames: 2 frames per leaf x 4 domains x 2 variants = 16 rows per leaf.
  const leafLabels = ALL_LEAVES.map((l) => l.label);
  for (let li = 0; li < leafLabels.length; li++) {
    const leaf = leafLabels[li];
    const frames = leafFrames[leaf];
    for (let fi = 0; fi < frames.length; fi++) {
      const frame = frames[fi];
      for (const domain of domains) {
        const domainIndex = domainIds.indexOf(domain.id);
        for (let variant = 0; variant < 2; variant++) {
          const ctx = contextFor(domain, domainIndex * 13 + li * 5 + fi * 2 + variant, variant, li + fi * 3);
          const id = `stress-${split}-${domain.id}-leaf-${String(li + 1).padStart(2, "0")}-${fi + 1}-${variant + 1}`;
          rows.push(makeRow(id, fill(frame.text, ctx), frame.labels, {
            domain: domain.id, split, origin: "stress-leaf", product: domain.product,
            templateId: `stress-leaf:${split}:${li + 1}:${fi + 1}`,
          }));
        }
      }
    }
  }

  // 2. Novel directive prompts: every directive once per domain.
  for (let fi = 0; fi < directives.length; fi++) {
    const frame = directives[fi];
    for (const domain of domains) {
      const domainIndex = domainIds.indexOf(domain.id);
      const ctx = contextFor(domain, domainIndex * 19 + fi * 3, domainIndex + fi, fi);
      const id = `stress-${split}-${domain.id}-directive-${String(fi + 1).padStart(2, "0")}`;
      rows.push(makeRow(id, fill(frame.text, ctx), frame.labels, {
        domain: domain.id, split, origin: "stress-directive", product: domain.product,
        templateId: `stress-directive:${split}:${fi + 1}`,
      }));
    }
  }

  // 3. Novel multi-part scenario drafts: each scenario once per domain.
  for (let si = 0; si < scenarios.length; si++) {
    const scenario = scenarios[si];
    for (const domain of domains) {
      const domainIndex = domainIds.indexOf(domain.id);
      const draftId = `stress-${split}-${domain.id}-draft-${scenario.id}`;
      for (let pi = 0; pi < scenario.parts.length; pi++) {
        const part = scenario.parts[pi];
        const ctx = contextFor(domain, domainIndex * 7 + si * 11 + pi, domainIndex + si + pi, si * 2 + pi);
        const id = `${draftId}-p${pi + 1}`;
        rows.push(makeRow(id, fill(part.text, ctx), part.labels, {
          domain: domain.id, split, origin: "stress-scenario-part", product: domain.product,
          draftId, partIndex: pi,
          templateId: `stress-scenario:${split}:${scenario.id}:p${pi + 1}`,
        }));
      }
    }
  }

  // 4. Concrete handwritten briefs: one per domain in order.
  for (let bi = 0; bi < briefs.length; bi++) {
    const brief = briefs[bi];
    const domain = domains[bi % domains.length];
    const domainIndex = domainIds.indexOf(domain.id);
    const draftId = `stress-${split}-${domain.id}-brief-${brief.id}`;
    for (let pi = 0; pi < brief.parts.length; pi++) {
      const part = brief.parts[pi];
      const ctx = contextFor(domain, domainIndex * 23 + bi * 7 + pi, bi + pi, bi * 3 + pi);
      const id = `${draftId}-p${pi + 1}`;
      rows.push(makeRow(id, fill(part.text, ctx), part.labels, {
        domain: domain.id, split, origin: "stress-brief-part", product: domain.product,
        draftId, partIndex: pi,
        templateId: `stress-brief:${split}:${brief.id}:p${pi + 1}`,
      }));
    }
  }

  // 5. Vague negative prompts with no named area or concrete change.
  for (let vi = 0; vi < vagueBases.length; vi++) {
    for (let d = 0; d < domains.length; d++) {
      const domain = domains[d];
      const base = vagueBases[vi];
      const tail = STRESS_VAGUE_TAILS[(vi + d) % STRESS_VAGUE_TAILS.length];
      const id = `stress-${split}-${domain.id}-vague-${String(vi + 1).padStart(2, "0")}`;
      rows.push(makeRow(id, `${base} ${tail}.`, [], {
        domain: domain.id, split, origin: "stress-vague-negative", product: domain.product,
        templateId: `stress-vague:${split}:${vi + 1}`,
      }));
    }
  }

  return rows.filter(Boolean);
}

function resolveFrameText(frame) {
  return typeof frame === "string" ? frame : frame.text;
}

function skeleton(text) {
  return normalize(String(text).replace(/\{\w+\}/g, " {} ").replace(/\{\}/g, "{}"));
}

function loadTrainingTemplateTexts() {
  const texts = [];
  for (const [leaf, frames] of Object.entries(LEAF_FRAMES)) {
    for (const frame of frames) texts.push({ id: `leaf:${leaf}`, text: resolveFrameText(frame) });
  }
  for (const [i, frame] of DIRECTIVE_FRAMES.entries()) texts.push({ id: `directive:${i + 1}`, text: frame.text });
  for (const scenario of SCENARIO_DRAFTS) {
    for (const [i, part] of scenario.parts.entries()) texts.push({ id: `scenario:${scenario.id}:${i + 1}`, text: part.text });
  }
  for (const base of VAGUE_BASES) texts.push({ id: "vague-base", text: base });
  for (const tail of VAGUE_TAILS) texts.push({ id: "vague-tail", text: tail });
  return texts;
}

function stressTemplateTexts() {
  const texts = [];
  for (const [split, frames] of [["dev", STRESS_DEV_LEAF_FRAMES], ["confirm", STRESS_CONFIRM_LEAF_FRAMES]]) {
    for (const [leaf, list] of Object.entries(frames)) {
      for (const [i, frame] of list.entries()) texts.push({ split, id: `leaf:${leaf}:${split}:${i + 1}`, text: frame.text });
    }
  }
  for (const [split, list] of [["dev", STRESS_DEV_DIRECTIVES], ["confirm", STRESS_CONFIRM_DIRECTIVES]]) {
    for (const [i, frame] of list.entries()) texts.push({ split, id: `directive:${split}:${i + 1}`, text: frame.text });
  }
  for (const [split, list] of [["dev", STRESS_DEV_SCENARIOS], ["confirm", STRESS_CONFIRM_SCENARIOS]]) {
    for (const scenario of list) {
      for (const [i, part] of scenario.parts.entries()) texts.push({ split, id: `scenario:${split}:${scenario.id}:${i + 1}`, text: part.text });
    }
  }
  for (const [split, list] of [["dev", STRESS_DEV_BRIEFS], ["confirm", STRESS_CONFIRM_BRIEFS]]) {
    for (const brief of list) {
      for (const [i, part] of brief.parts.entries()) texts.push({ split, id: `brief:${split}:${brief.id}:${i + 1}`, text: part.text });
    }
  }
  return texts;
}

function validateStressLabels() {
  const guarded = [];
  for (const [split, frames] of [["dev", STRESS_DEV_LEAF_FRAMES], ["confirm", STRESS_CONFIRM_LEAF_FRAMES]]) {
    for (const [leaf, list] of Object.entries(frames)) {
      for (const [i, frame] of list.entries()) guarded.push({ key: `stress-leaf:${split}:${leaf}:${i + 1}`, text: frame.text, labels: frame.labels });
    }
  }
  for (const [split, list] of [["dev", STRESS_DEV_DIRECTIVES], ["confirm", STRESS_CONFIRM_DIRECTIVES]]) {
    for (const [i, frame] of list.entries()) guarded.push({ key: `stress-directive:${split}:${i + 1}`, text: frame.text, labels: frame.labels });
  }
  for (const [split, list] of [["dev", STRESS_DEV_SCENARIOS], ["confirm", STRESS_CONFIRM_SCENARIOS]]) {
    for (const scenario of list) {
      for (const [i, part] of scenario.parts.entries()) guarded.push({ key: `stress-scenario:${split}:${scenario.id}:p${i + 1}`, text: part.text, labels: part.labels });
    }
  }
  for (const [split, list] of [["dev", STRESS_DEV_BRIEFS], ["confirm", STRESS_CONFIRM_BRIEFS]]) {
    for (const brief of list) {
      for (const [i, part] of brief.parts.entries()) guarded.push({ key: `stress-brief:${split}:${brief.id}:p${i + 1}`, text: part.text, labels: part.labels });
    }
  }
  return assertV4TemplateLabels(guarded);
}

const devLeafCount = validateFrames(STRESS_DEV_LEAF_FRAMES, "dev");
const confirmLeafCount = validateFrames(STRESS_CONFIRM_LEAF_FRAMES, "confirm");
validateStressLabels();

const splits = {
  dev: generateSplit("dev", STRESS_DEV_DOMAIN_IDS, STRESS_DEV_LEAF_FRAMES, STRESS_DEV_DIRECTIVES, STRESS_DEV_SCENARIOS, STRESS_DEV_BRIEFS, STRESS_DEV_VAGUE_BASES),
  confirm: generateSplit("confirm", STRESS_CONFIRM_DOMAIN_IDS, STRESS_CONFIRM_LEAF_FRAMES, STRESS_CONFIRM_DIRECTIVES, STRESS_CONFIRM_SCENARIOS, STRESS_CONFIRM_BRIEFS, STRESS_CONFIRM_VAGUE_BASES),
};

// Leakage guard against frozen evaluation references.
const referencePieces = loadReferencePieces(ROOT);
const leakageRemoved = [];
for (const split of ["dev", "confirm"]) {
  splits[split] = splits[split].filter((row) => {
    const match = leakMatch(row.text, referencePieces, 0.7);
    if (!match) return true;
    leakageRemoved.push({ id: row.id, split, text: row.text, ...match });
    return false;
  });
}

// Novelty check against the frozen v2 training/calibration/test corpus rows.
const v2 = JSON.parse(readFileSync(V2_CORPUS, "utf8"));
const v2Rows = ["train", "calibration", "test"].flatMap((s) => v2.splits[s]);
const v2Tokens = v2Rows.map((row) => ({ id: row.id, set: tokenSet(row.text), key: tokenKey(row.text) }));
const rowNovelty = [];
for (const split of ["dev", "confirm"]) {
  for (const row of splits[split]) {
    const key = tokenKey(row.text);
    const set = tokenSet(row.text);
    let maxJ = 0;
    let maxId = null;
    let exact = false;
    for (const other of v2Tokens) {
      if (other.key === key) { exact = true; maxJ = 1; maxId = other.id; break; }
      const j = jaccard(set, other.set);
      if (j > maxJ) { maxJ = j; maxId = other.id; }
    }
    rowNovelty.push({ split, id: row.id, maxJaccard: Number(maxJ.toFixed(4)), nearest: maxId, exact });
  }
}
const v2ExactMatches = rowNovelty.filter((r) => r.exact);
const v2NearMatches = rowNovelty.filter((r) => !r.exact && r.maxJaccard >= 0.7);

// Template-level novelty check against the v2 template bank.
const trainingTemplates = loadTrainingTemplateTexts().map((tpl) => ({ ...tpl, norm: skeleton(tpl.text), tokens: tokenSet(tpl.text) }));
const ourTemplates = stressTemplateTexts().map((tpl) => ({ ...tpl, norm: skeleton(tpl.text), tokens: tokenSet(tpl.text) }));
const templateNearest = ourTemplates.map((tpl) => {
  let best = { similarity: 0, id: null, text: null };
  let identical = false;
  for (const other of trainingTemplates) {
    if (other.norm === tpl.norm) { identical = true; best = { similarity: 1, id: other.id, text: other.text }; break; }
    const j = jaccard(tpl.tokens, other.tokens);
    if (j > best.similarity) best = { similarity: j, id: other.id, text: other.text };
  }
  return { id: tpl.id, text: tpl.text, identical, nearest: best.id, nearestText: best.text, similarity: Number(best.similarity.toFixed(4)) };
});
const templateIdentical = templateNearest.filter((t) => t.identical);
const templateHighSimilarity = templateNearest.filter((t) => t.similarity >= 0.7).sort((a, b) => b.similarity - a.similarity);

const all = [...splits.dev, ...splits.confirm];
const ids = new Set();
for (const row of all) {
  if (ids.has(row.id)) throw new Error(`duplicate stress id ${row.id}`);
  ids.add(row.id);
}
const leafSupport = Object.fromEntries(ALL_LEAVES.map((l) => [l.label, { dev: 0, confirm: 0 }]));
const originCounts = {};
const domainSupport = {};
const draftCounts = { dev: { total: 0, multiPart: 0 }, confirm: { total: 0, multiPart: 0 } };
for (const split of ["dev", "confirm"]) {
  const groups = new Map();
  for (const row of splits[split]) {
    for (const leaf of row.leaves) leafSupport[leaf][split]++;
    originCounts[row.origin] = (originCounts[row.origin] ?? 0) + 1;
    domainSupport[row.domain] = (domainSupport[row.domain] ?? 0) + 1;
    if (row.draftId) {
      if (!groups.has(row.draftId)) groups.set(row.draftId, []);
      groups.get(row.draftId).push(row);
    }
  }
  for (const rows of groups.values()) {
    draftCounts[split].total++;
    if (rows.length > 1) draftCounts[split].multiPart++;
  }
}
const noveltySummary = (split) => {
  const values = rowNovelty.filter((r) => r.split === split).map((r) => r.maxJaccard).sort((a, b) => a - b);
  const q = (p) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
  return {
    rows: values.length,
    maxJaccardMedian: Number(q(0.5).toFixed(4)),
    maxJaccardP90: Number(q(0.9).toFixed(4)),
    maxJaccardMax: Number((values[values.length - 1] ?? 0).toFixed(4)),
    exactMatches: v2ExactMatches.filter((r) => r.split === split).length,
    nearMatchesOver0_7: v2NearMatches.filter((r) => r.split === split).length,
  };
};

const doc = {
  meta: {
    version: "1.0",
    created: "2026-12-23",
    sourceVersion: `${CORPUS_SOURCE_VERSION}-stress-v1`,
    generator: "prototype/learned-tier/corpus/generate-stress-corpus.mjs",
    splitPolicy: "Two novel stress splits: dev and confirm. Both use 4 new domains disjoint from the 31 v2 domains, and separate novel template banks disjoint from the v2 templates. Dev is for boundary iteration; confirm is the locked evaluation split.",
    labelSource: "Constructive labels written under corpus/audit/label-guide.md with independent blind audit reported separately.",
    consentPolicy: {
      version: CONSENT_VERSION,
      mode: "synthetic-owned",
      statement: "No real user prompt, study log, recorded answer, workspace file or QUICK_SYSTEM example was collected or used. All rows are repository-authored synthetic text with no personal data.",
      rowConsentKind: "synthetic-owned",
    },
    splitDomains: { dev: STRESS_DEV_DOMAIN_IDS, confirm: STRESS_CONFIRM_DOMAIN_IDS },
    counts: { dev: splits.dev.length, confirm: splits.confirm.length, total: all.length },
    frameCount: devLeafCount + confirmLeafCount,
    originCounts,
    draftCounts,
    domainSupport,
    leafSupport,
    leakageGuard: {
      thresholdJaccard: 0.7,
      referenceMatchesRemoved: leakageRemoved.length,
      removed: leakageRemoved.slice(0, 25),
      v2ExactMatches: v2ExactMatches.length,
      v2NearMatchesOver0_7: v2NearMatches.length,
      novelty: { dev: noveltySummary("dev"), confirm: noveltySummary("confirm") },
    },
    templateNovelty: {
      comparedTemplates: trainingTemplates.length,
      stressTemplates: ourTemplates.length,
      exactTemplateMatches: templateIdentical.length,
      exactMatches: templateIdentical.slice(0, 25),
      highSimilarityCount: templateHighSimilarity.length,
      highSimilarity: templateHighSimilarity.slice(0, 25),
    },
    metaNote: "Fresh templated and concrete prompts with novel domains and phrasings. Still synthetic, repository-authored text, not real user data.",
  },
  splits,
};

const hash = createHash("sha256").update(JSON.stringify(doc)).digest("hex");
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n");
console.log(JSON.stringify({
  out: OUT,
  sha256: hash,
  counts: doc.meta.counts,
  domains: { dev: STRESS_DEV_DOMAIN_IDS, confirm: STRESS_CONFIRM_DOMAIN_IDS },
  originCounts,
  draftCounts,
  minLeafSupport: Object.entries(leafSupport).sort((a, b) => Math.min(a[1].dev, a[1].confirm) - Math.min(b[1].dev, b[1].confirm)).slice(0, 5),
  leakageRemoved: leakageRemoved.length,
  v2ExactMatches: v2ExactMatches.length,
  v2NearMatches: v2NearMatches.length,
  novelty: doc.meta.leakageGuard.novelty,
  templateIdentical: templateIdentical.slice(0, 10),
  templateHighSimilarity: templateHighSimilarity.slice(0, 15),
  bytes: JSON.stringify(doc).length,
}, null, 2));
if (leakageRemoved.length || v2ExactMatches.length || v2NearMatches.length > 5 || templateIdentical.length || templateHighSimilarity.length) process.exitCode = 1;
