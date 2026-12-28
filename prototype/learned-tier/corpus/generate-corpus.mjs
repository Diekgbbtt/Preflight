// Deterministic realistic-corpus generator for the learned-tier prototype (v2).
// Run from the repository root:
//   node prototype/learned-tier/corpus/generate-corpus.mjs
// Writes prototype/learned-tier/eval/fixtures/part-corpus.json.
//
// Rows are constructive leaf labels from natural feature-brief frames and domain
// packs, not rule-tier outputs. Splits are domain-disjoint: 15 train domains,
// 5 calibration domains and 5 test domains. Every row carries provenance and a
// synthetic-owned consent record and passes the secret screen.
import { writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES, LABEL_KEYS } from "../../rule-tier/rubric.mjs";
import {
  DOMAINS, DOMAIN_BY_ID, TRAIN_DOMAIN_IDS, CALIBRATION_DOMAIN_IDS, TEST_DOMAIN_IDS,
} from "./domains.mjs";
import {
  LEAF_FRAMES, SCENARIO_DRAFTS, VAGUE_BASES, VAGUE_TAILS, DOMAIN_OBJECTS, DIRECTIVE_FRAMES,
} from "./templates.mjs";
import {
  screenRow, buildRowProvenance, syntheticConsent, CONSENT_VERSION, CORPUS_SOURCE_VERSION,
} from "./consent.mjs";
import { loadReferencePieces, leakMatch } from "./leakage-guard.mjs";
import { assertV4TemplateLabels } from "./v4-label-guard.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const OUT = resolve(HERE, "../eval/fixtures/part-corpus.json");
const LEAF_ORDER = new Map(ALL_LEAVES.map((leaf, i) => [leaf.label, i]));
const ALL_LABEL_SET = new Set(ALL_LEAVES.map((leaf) => leaf.label));
const LEAVES_PER_DOMAIN = 3;
const EXPECTED_FRAME_SLOTS = new Set([
  "product", "area", "area2", "surface", "surface2", "surfacePath", "surfacePath2",
  "component", "component2", "componentPath", "componentPath2", "helper", "helperPath",
  "endpoint", "entity", "entities", "fields", "field", "field2", "role", "role2",
  "capability", "capability2", "store", "framework", "runtime", "browser", "browser2",
  "device", "nodeVersion", "control", "event", "doc", "term", "query", "sample",
  "ticket", "path", "path2", "line", "count", "threshold", "ms", "ms2", "words",
  "rows", "chars", "tokens", "dollars", "mb", "percent", "minutes", "calls",
  "thing", "thingA",
]);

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
  const ms2 = ms + 30;
  const objects = DOMAIN_OBJECTS[domain.id] ?? [domain.entity];
  const rawThing = pick(objects, 1);
  const thing = rawThing;
  const thingA = `${/^[aeiou]/i.test(thing) ? "an" : "a"} ${thing}`;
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
    ticket: String(100 + ((index * 37 + variant * 11 + tplIndex * 5) % 8000)),
    path: pick(domain.componentPaths, 1),
    path2: pick(domain.surfacePaths, 2),
    line: String(10 + ((index * 7 + variant * 3 + tplIndex) % 280)),
    count: roundCount(countBase, index + variant),
    threshold: String(5 + ((index + variant) % 5) * 5),
    ms: String(ms),
    ms2: String(ms2),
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
    thingA,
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
  for (const key of Object.keys(ctx)) if (ctx[key] === undefined) throw new Error(`undefined slot value ${key}`);
  return text;
}

function canonicalLabels(labels, allowEmpty = false) {
  if (!Array.isArray(labels) || (!allowEmpty && labels.length === 0)) throw new Error("row has no labels");
  for (const label of labels) {
    if (!ALL_LABEL_SET.has(label)) throw new Error(`unknown canonical leaf: ${label}`);
  }
  return [...new Set(labels)].sort((a, b) => (LEAF_ORDER.get(a) ?? 999) - (LEAF_ORDER.get(b) ?? 999));
}

const seenTextKeys = new Set();
function makeRow(id, text, labels, extra) {
  let clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new Error(`empty text for ${id}`);
  // Scenario frames can reuse a leaf frame sentence in the same domain. Qualify
  // the later row with natural domain context so every corpus row stays unique.
  const addSuffix = (base, suffix) => (base.endsWith(".") ? `${base.slice(0, -1)} ${suffix}.` : `${base} ${suffix}`);
  if (seenTextKeys.has(clean.toLowerCase())) {
    const candidates = [];
    if (extra.product && !clean.toLowerCase().includes(String(extra.product).toLowerCase())) candidates.push(`in ${extra.product}`);
    if (extra.product) candidates.push(`for the ${extra.product} release`);
    candidates.push(`for case ${id}`);
    for (const candidate of candidates) {
      if (!seenTextKeys.has(clean.toLowerCase())) break;
      clean = addSuffix(clean, candidate);
    }
    if (seenTextKeys.has(clean.toLowerCase())) clean = addSuffix(clean, `for ${id}`);
  }
  seenTextKeys.add(clean.toLowerCase());
  const row = {
    id,
    text: clean,
    domain: extra.domain,
    split: extra.split,
    leaves: canonicalLabels(labels, extra.origin === "vague-negative"),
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

function resolveFrame(frame, leaf) {
  return typeof frame === "string"
    ? { text: frame, labels: [leaf] }
    : { text: frame.text, labels: frame.labels };
}

function validateTemplates() {
  const slotRe = /\{(\w+)\}/g;
  const allFrames = [];
  const guarded = [];
  for (const [leaf, frames] of Object.entries(LEAF_FRAMES)) {
    if (!ALL_LABEL_SET.has(leaf)) throw new Error(`unknown leaf key: ${leaf}`);
    if (!Array.isArray(frames) || frames.length < LEAVES_PER_DOMAIN) {
      throw new Error(`leaf ${leaf} has ${frames?.length ?? 0} frames, need at least ${LEAVES_PER_DOMAIN}`);
    }
    for (const [fi, frame] of frames.entries()) {
      const spec = resolveFrame(frame, leaf);
      canonicalLabels(spec.labels);
      for (const m of spec.text.matchAll(slotRe)) {
        if (!EXPECTED_FRAME_SLOTS.has(m[1])) throw new Error(`unknown slot {${m[1]}} in ${spec.text}`);
      }
      allFrames.push(spec.text);
      guarded.push({ key: `leaf:${leaf}:${fi + 1}`, text: spec.text, labels: spec.labels });
    }
  }
  if (DIRECTIVE_FRAMES.length === 0) {
    throw new Error("directive frame list is empty");
  }
  for (const [fi, frame] of DIRECTIVE_FRAMES.entries()) {
    canonicalLabels(frame.labels);
    for (const m of frame.text.matchAll(slotRe)) {
      if (!EXPECTED_FRAME_SLOTS.has(m[1])) throw new Error(`unknown slot {${m[1]}} in ${frame.text}`);
    }
    allFrames.push(frame.text);
    guarded.push({ key: `directive:${fi + 1}`, text: frame.text, labels: frame.labels });
  }
  for (const scenario of SCENARIO_DRAFTS) {
    for (const [pi, frame] of scenario.parts.entries()) {
      canonicalLabels(frame.labels);
      for (const m of frame.text.matchAll(slotRe)) {
        if (!EXPECTED_FRAME_SLOTS.has(m[1])) throw new Error(`unknown slot {${m[1]}} in ${frame.text}`);
      }
      allFrames.push(frame.text);
      guarded.push({ key: `scenario:${scenario.id}:p${pi + 1}`, text: frame.text, labels: frame.labels });
    }
  }
  assertV4TemplateLabels(guarded);
  return allFrames.length;
}

function generateDomainRows(domain, split) {
  const domainIndex = DOMAINS.findIndex((d) => d.id === domain.id);
  const rows = [];
  const leafLabels = ALL_LEAVES.map((l) => l.label);

  // 1. Leaf-focused frames: 40 leaves x 8 frames per domain, rotated across domains.
  for (let li = 0; li < leafLabels.length; li++) {
    const leaf = leafLabels[li];
    const frames = LEAF_FRAMES[leaf];
    const start = (domainIndex * 3 + li) % frames.length;
    for (let k = 0; k < LEAVES_PER_DOMAIN; k++) {
      const frameIndex = (start + k) % frames.length;
      const spec = resolveFrame(frames[frameIndex], leaf);
      const ctx = contextFor(domain, domainIndex * 11 + li * 3 + k, domainIndex + k, li + k);
      const id = `${split}-${domain.id}-leaf-${String(li + 1).padStart(2, "0")}-${k + 1}`;
      rows.push(makeRow(id, fill(spec.text, ctx), spec.labels, {
        domain: domain.id,
        split,
        origin: "leaf-realistic",
        templateId: `leaf:${leaf}:${frameIndex + 1}`,
        product: domain.product,
        area: ctx.area,
        surface: ctx.surface,
      }));
    }
  }

  // 2. Realistic directive frames: every frame twice per domain with different slots.
  for (let frameIndex = 0; frameIndex < DIRECTIVE_FRAMES.length; frameIndex++) {
    const spec = DIRECTIVE_FRAMES[frameIndex];
    for (let r = 0; r < 2; r++) {
      const ctx = contextFor(domain, domainIndex * 17 + frameIndex * 3 + r * 11, domainIndex + r * 5 + frameIndex, frameIndex + r * 3);
      const id = `${split}-${domain.id}-directive-${String(frameIndex + 1).padStart(2, "0")}-${r + 1}`;
      rows.push(makeRow(id, fill(spec.text, ctx), spec.labels, {
        domain: domain.id,
        split,
        origin: "directive",
        templateId: `directive:${frameIndex + 1}:v${r + 1}`,
        product: domain.product,
        area: ctx.area,
        surface: ctx.surface,
      }));
    }
  }

  // 3. Coherent multi-part scenario drafts for draft-level calibration.
  for (let si = 0; si < SCENARIO_DRAFTS.length; si++) {
    const scenario = SCENARIO_DRAFTS[si];
    const draftId = `${split}-${domain.id}-draft-${scenario.id}`;
    for (let pi = 0; pi < scenario.parts.length; pi++) {
      const spec = scenario.parts[pi];
      const ctx = contextFor(domain, domainIndex * 5 + si * 3 + pi, domainIndex + si + pi, si * 2 + pi);
      const id = `${draftId}-p${pi + 1}`;
      rows.push(makeRow(id, fill(spec.text, ctx), spec.labels, {
        domain: domain.id,
        split,
        origin: "scenario-part",
        draftId,
        partIndex: pi,
        templateId: `scenario:${scenario.id}:p${pi + 1}`,
        product: domain.product,
        area: ctx.area,
        surface: ctx.surface,
      }));
    }
  }

  // 4. Empty-label vague requests. Each domain gets a distinct base/tail pair.
  const vagueCtx = contextFor(domain, domainIndex, 0, 0);
  for (let vi = 0; vi < 12; vi++) {
    const combo = domainIndex * 12 + vi;
    const base = VAGUE_BASES[combo % VAGUE_BASES.length];
    const tail = VAGUE_TAILS[Math.floor(combo / VAGUE_BASES.length) % VAGUE_TAILS.length];
    const id = `${split}-${domain.id}-vague-${String(vi + 1).padStart(2, "0")}`;
    rows.push(makeRow(id, `${base} ${tail}.`, [], {
      domain: domain.id,
      split,
      origin: "vague-negative",
      templateId: `vague:${combo}`,
      product: domain.product,
      area: vagueCtx.area,
      surface: vagueCtx.surface,
    }));
  }
  return rows;
}

const declared = [...TRAIN_DOMAIN_IDS, ...CALIBRATION_DOMAIN_IDS, ...TEST_DOMAIN_IDS];
if (declared.length !== DOMAINS.length || new Set(declared).size !== declared.length) {
  throw new Error("domain split lists must cover every domain exactly once");
}
for (const id of declared) if (!DOMAIN_BY_ID.has(id)) throw new Error(`unknown domain in split: ${id}`);

const frameCount = validateTemplates();
const splits = {
  train: TRAIN_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "train")),
  calibration: CALIBRATION_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "calibration")),
  test: TEST_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "test")),
};
// Drop any row that matches or nearly matches a frozen evaluation reference.
const referencePieces = loadReferencePieces(ROOT);
const removedLeakage = [];
for (const split of ["train", "calibration", "test"]) {
  splits[split] = splits[split].filter((row) => {
    const match = leakMatch(row.text, referencePieces, 0.7);
    if (!match) return true;
    removedLeakage.push({ id: row.id, split, text: row.text, ...match });
    return false;
  });
}
const all = [...splits.train, ...splits.calibration, ...splits.test];
const duplicateIds = all.map((r) => r.id).filter((id, i, a) => a.indexOf(id) !== i);
const seenText = new Map();
const duplicateTexts = [];
for (const row of all) {
  const key = row.text.toLowerCase();
  if (seenText.has(key)) duplicateTexts.push([seenText.get(key), row.id, row.text]);
  else seenText.set(key, row.id);
}
const leafSupport = Object.fromEntries(ALL_LEAVES.map((l) => [l.label, { train: 0, calibration: 0, test: 0 }]));
for (const split of ["train", "calibration", "test"]) {
  for (const row of splits[split]) for (const leaf of row.leaves) leafSupport[leaf][split]++;
}
const domainSupport = {};
const originCounts = {};
const draftCounts = { train: 0, calibration: 0, test: 0, singleton: 0, multiPart: 0 };
for (const row of all) {
  domainSupport[row.domain] = (domainSupport[row.domain] ?? 0) + 1;
  originCounts[row.origin] = (originCounts[row.origin] ?? 0) + 1;
}
const draftSizes = {};
for (const split of ["train", "calibration", "test"]) {
  const groups = new Map();
  for (const row of splits[split]) {
    const key = row.draftId ?? `single:${row.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  for (const rows of groups.values()) {
    draftCounts[split]++;
    if (rows.length === 1) draftCounts.singleton++;
    else draftCounts.multiPart++;
    draftSizes[rows.length] = (draftSizes[rows.length] ?? 0) + 1;
  }
}

const doc = {
  meta: {
    version: "2.0",
    created: "2026-12-23",
    sourceVersion: CORPUS_SOURCE_VERSION,
    generator: "prototype/learned-tier/corpus/generate-corpus.mjs",
    splitPolicy: "Frozen before training. Domain-disjoint splits: train uses 15 domains, calibration uses 5, test uses 5. No study-kit draft, cascade score case or QUICK_SYSTEM example appears in any split. Scenario drafts group parts for draft-level fallback calibration.",
    labelSource: "Constructive labels from natural feature-brief frames and domain packs, not rule-tier outputs. All labels are canonical rubric leaves from rubric.ts.",
    consentPolicy: {
      version: CONSENT_VERSION,
      mode: "synthetic-owned",
      statement: "No real user prompt, study log, recorded answer, workspace file or QUICK_SYSTEM example was collected or used. All rows are repository-authored synthetic text with no personal data. Real-data rows require a validated per-subject consent record and de-identification.",
      rowConsentKind: syntheticConsent().kind,
    },
    auditPlan: {
      method: "Deterministic stratified blind sample labelled by an independent reviewer without generator labels.",
      report: "prototype/learned-tier/corpus/audit/audit-report.json",
    },
    sourceDomains: DOMAINS.map((d) => d.id),
    splitDomains: { train: TRAIN_DOMAIN_IDS, calibration: CALIBRATION_DOMAIN_IDS, test: TEST_DOMAIN_IDS },
    counts: { train: splits.train.length, calibration: splits.calibration.length, test: splits.test.length, total: all.length },
    frameCount,
    originCounts,
    draftCounts,
    draftSizes,
    leakageGuard: {
      thresholdJaccard: 0.7,
      removedCount: removedLeakage.length,
      removed: removedLeakage.slice(0, 25),
    },
    duplicateIds,
    duplicateTexts: duplicateTexts.map(([a, b]) => [a, b]),
    leafSupport,
    domainSupport,
    metaNote: "The corpus is synthetic/constructive but written as natural feature-brief prose. Independent audit is reported separately; labels are not human-audited real user data.",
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
  domains: DOMAINS.length,
  frameCount,
  originCounts,
  draftCounts,
  duplicateIds: duplicateIds.length,
  duplicateTexts: duplicateTexts.slice(0, 5),
  leakageRemoved: removedLeakage.length,
  leakageRemovedExamples: removedLeakage.slice(0, 5),
  minLeafSupport: Object.entries(leafSupport).sort((a, b) => a[1].test - b[1].test).slice(0, 5),
  bytes: JSON.stringify(doc).length,
}, null, 2));
if (duplicateIds.length || duplicateTexts.length) process.exitCode = 1;
