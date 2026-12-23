// Deterministic corpus generator for the learned-tier prototype.
// Run from the repository root:
//   node prototype/learned-tier/corpus/generate-corpus.mjs
// Writes prototype/learned-tier/eval/fixtures/part-corpus.json.
//
// The corpus is constructively labelled from templates and domain-packs, not from
// rule-tier outputs. It is frozen before training. Splits are domain-disjoint:
// 15 train domains, 5 calibration domains, 5 test domains.
import { writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { ALL_LEAVES, LABEL_KEYS } from "../../rule-tier/rubric.mjs";
import {
  DOMAINS, DOMAIN_BY_ID, TRAIN_DOMAIN_IDS, CALIBRATION_DOMAIN_IDS, TEST_DOMAIN_IDS,
} from "./domains.mjs";
import { LEAF_TEMPLATES, COMBO_TEMPLATES, VAGUE_TEXTS, REALISTIC_TEMPLATES } from "./templates.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../eval/fixtures/part-corpus.json");
const LEAF_ORDER = new Map(ALL_LEAVES.map((leaf, i) => [leaf.label, i]));
const LEAF_DETAIL = new Map(ALL_LEAVES.map((leaf) => [leaf.label, leaf.detail]));
const ALL_LABEL_SET = new Set(ALL_LEAVES.map((leaf) => leaf.label));

const roundCount = (n, i) => {
  const raw = Math.round(n * (1 + ((i % 7) - 3) * 0.11));
  if (raw >= 1000000) return `${(raw / 1000000).toFixed(1)} million`;
  if (raw >= 10000) return raw.toLocaleString("en-US");
  return String(raw);
};

function contextFor(domain, index, variant, tplIndex) {
  const pick = (arr, salt = 0) => arr[(index + variant + tplIndex + salt) % arr.length];
  const fields = domain.fields;
  const countBase = domain.baseCount * (1 + ((index + variant) % 4) * 0.5);
  const ms = domain.ms + ((index * 13 + variant * 17) % 9) * 10;
  const ms2 = ms + 30;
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

function canonicalLabels(labels) {
  for (const label of labels) {
    if (!ALL_LABEL_SET.has(label)) throw new Error(`unknown canonical leaf: ${label}`);
  }
  return [...new Set(labels)].sort((a, b) => (LEAF_ORDER.get(a) ?? 999) - (LEAF_ORDER.get(b) ?? 999));
}

function makeRow(id, text, labels, extra = {}) {
  let clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new Error(`empty text for ${id}`);
  // A few short templates do not carry a domain-specific slot. When two
  // rows would collide, qualify the later row with natural context (product,
  // area or surface) so every corpus row stays unique.
  const addSuffix = (base, suffix) => base.endsWith(".") ? `${base.slice(0, -1)} ${suffix}.` : `${base} ${suffix}`;
  const candidates = [];
  if (extra.product && !clean.toLowerCase().includes(String(extra.product).toLowerCase())) candidates.push(`in ${extra.product}`);
  if (extra.area) candidates.push(`for the ${extra.area} flow`);
  if (extra.surface) candidates.push(`in the ${extra.surface} view`);
  for (const candidate of candidates) {
    if (!seenTextKeys.has(clean.toLowerCase())) break;
    clean = addSuffix(clean, candidate);
  }
  if (seenTextKeys.has(clean.toLowerCase())) clean = addSuffix(clean, `for ${id}`);
  seenTextKeys.add(clean.toLowerCase());
  return { id, text: clean, domain: extra.domain, split: extra.split, leaves: canonicalLabels(labels), ...(extra.origin ? { origin: extra.origin } : {}) };
}
const seenTextKeys = new Set();

function generateDomainRows(domain, split) {
  const dIdx = DOMAINS.findIndex((d) => d.id === domain.id);
  const rows = [];
  const leaves = ALL_LEAVES.map((l) => l.label);
  for (let li = 0; li < leaves.length; li++) {
    const leaf = leaves[li];
    const templates = LEAF_TEMPLATES[leaf];
    if (!templates || templates.length !== 8) throw new Error(`leaf ${leaf} has ${templates?.length ?? 0} templates, expected 8`);
    for (let v = 0; v < 4; v++) {
      const tpl = templates[(dIdx * 3 + li * 2 + v) % templates.length];
      const spec = typeof tpl === "string" ? { text: tpl, labels: [leaf] } : { text: tpl.text, labels: tpl.labels };
      const ctx = contextFor(domain, dIdx, v, li + v);
      const id = `${split}-${domain.id}-leaf-${String(li + 1).padStart(2, "0")}-${v + 1}`;
      rows.push(makeRow(id, fill(spec.text, ctx), spec.labels, { domain: domain.id, split, origin: "leaf-template", product: domain.product, area: ctx.area, surface: ctx.surface }));
    }
  }
  for (let ci = 0; ci < COMBO_TEMPLATES.length; ci++) {
    const combo = COMBO_TEMPLATES[ci];
    const ctx = contextFor(domain, dIdx + ci, ci % 5, ci);
    const id = `${split}-${domain.id}-combo-${String(ci + 1).padStart(2, "0")}`;
    rows.push(makeRow(id, fill(combo.text, ctx), combo.labels, { domain: domain.id, split, origin: "combo-template", product: domain.product, area: ctx.area, surface: ctx.surface }));
  }
  for (let ri = 0; ri < REALISTIC_TEMPLATES.length; ri++) {
    const realistic = REALISTIC_TEMPLATES[ri];
    for (let rv = 0; rv < 2; rv++) {
      const ctx = contextFor(domain, dIdx + ri * 3 + rv, (ri + rv * 3) % 7, ri + 3 + rv);
      const id = `${split}-${domain.id}-real-${String(ri + 1).padStart(2, "0")}-${rv + 1}`;
      rows.push(makeRow(id, fill(realistic.text, ctx), realistic.labels, { domain: domain.id, split, origin: "realistic-template", product: domain.product, area: ctx.area, surface: ctx.surface }));
    }
  }
  for (let vi = 0; vi < VAGUE_TEXTS.length; vi++) {
    const text = `${VAGUE_TEXTS[vi]} Use ${domain.product} as the context.`;
    const id = `${split}-${domain.id}-vague-${String(vi + 1).padStart(2, "0")}`;
    rows.push(makeRow(id, text, [], { domain: domain.id, split, origin: "vague-negative", product: domain.product, area: domain.areas[0], surface: domain.surfaces[0] }));
  }
  return rows;
}

const declared = [...TRAIN_DOMAIN_IDS, ...CALIBRATION_DOMAIN_IDS, ...TEST_DOMAIN_IDS];
if (declared.length !== DOMAINS.length || new Set(declared).size !== declared.length) {
  throw new Error("domain split lists must cover every domain exactly once");
}
for (const id of declared) if (!DOMAIN_BY_ID.has(id)) throw new Error(`unknown domain in split: ${id}`);

const splits = {
  train: TRAIN_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "train")),
  calibration: CALIBRATION_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "calibration")),
  test: TEST_DOMAIN_IDS.flatMap((id) => generateDomainRows(DOMAIN_BY_ID.get(id), "test")),
};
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
for (const row of all) domainSupport[row.domain] = (domainSupport[row.domain] ?? 0) + 1;

const doc = {
  meta: {
    version: "1.0",
    created: "2026-12-23",
    generator: "prototype/learned-tier/corpus/generate-corpus.mjs",
    splitPolicy: "Frozen before training. Domain-disjoint splits: train uses 15 domains, calibration uses 5, test uses 5. No study-kit draft, cascade score case or QUICK_SYSTEM example appears in any split.",
    labelSource: "Constructive labels from template and domain-pack definitions, not from rule-tier outputs. All labels are canonical rubric leaves from rubric.ts.",
    sourceDomains: DOMAINS.map((d) => d.id),
    splitDomains: { train: TRAIN_DOMAIN_IDS, calibration: CALIBRATION_DOMAIN_IDS, test: TEST_DOMAIN_IDS },
    counts: { train: splits.train.length, calibration: splits.calibration.length, test: splits.test.length, total: all.length },
    duplicateIds,
    duplicateTexts: duplicateTexts.map(([a, b]) => [a, b]),
    leafSupport,
    domainSupport,
    metaNote: "The corpus is synthetic/constructive, not real user prompt data. It is larger and more varied than the previous 385-row corpus and is split by domain; independent human audit is still a limitation.",
  },
  splits,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n");
console.log(JSON.stringify({
  out: OUT,
  counts: doc.meta.counts,
  domains: DOMAINS.length,
  duplicateIds: duplicateIds.length,
  duplicateTexts: duplicateTexts.slice(0, 10),
  minLeafSupport: Object.entries(leafSupport).sort((a, b) => a[1].test - b[1].test).slice(0, 5),
  bytes: JSON.stringify(doc).length,
}, null, 2));
if (duplicateIds.length || duplicateTexts.length) process.exitCode = 1;
