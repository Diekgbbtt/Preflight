// Leakage guard shared by the corpus generator and training harness.
// Compares corpus rows against frozen evaluation drafts, cases, examples and deep questions.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const normalize = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ");
const tokens = (s) => normalize(s).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
const tokenKey = (s) => tokens(s).join(" ");
const tokenSet = (s) => new Set(tokens(s));

export function sentencePieces(text) {
  return String(text).split(/\n|[.!?;](?:\s+|$)/).map((s) => s.trim()).filter(Boolean);
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

export function loadReferencePieces(root) {
  const fix = join(root, "prototype/draft-map/eval/fixtures");
  const loadJson = (p) => JSON.parse(readFileSync(p, "utf8"));
  const texts = [];
  const drafts = loadJson(join(fix, "drafts.json"));
  for (const d of drafts.drafts) texts.push({ id: `draft:${d.id}`, text: d.draft });
  const casesPath = join(root, "scripts/five-axis-cases.jsonl");
  const cases = readFileSync(casesPath, "utf8")
    .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
  for (const c of cases) texts.push({ id: `case:${c.id}`, text: c.draft });
  const calibration = loadJson(join(fix, "calibration.json"));
  for (const e of calibration.examples) texts.push({ id: `quick:${e.id}`, text: e.draft });
  const recordedPath = join(fix, "baseline-recorded.json");
  if (existsSync(recordedPath)) {
    const recorded = loadJson(recordedPath);
    for (const [id, text] of Object.entries(recorded.enhanced ?? {})) texts.push({ id: `enhanced:${id}`, text });
    for (const [id, v] of Object.entries(recorded.deep ?? {})) {
      for (const [i, q] of (v.questions ?? []).entries()) texts.push({ id: `deep:${id}:${i}`, text: q.question });
    }
  }
  const pieces = [];
  for (const ref of texts) for (const piece of sentencePieces(ref.text)) pieces.push({ id: ref.id, piece, key: tokenKey(piece), set: tokenSet(piece) });
  return pieces;
}

/** Return the first exact or near (>= threshold Jaccard) reference match for a text, or null. */
export function leakMatch(text, refPieces, threshold = 0.7) {
  const key = tokenKey(text);
  const set = tokenSet(text);
  for (const ref of refPieces) {
    if (ref.key === key) return { type: "exact", ref: ref.id, jaccard: 1 };
    const j = jaccard(set, ref.set);
    if (j >= threshold) return { type: "near", ref: ref.id, jaccard: Number(j.toFixed(2)) };
  }
  return null;
}

export { tokenKey, tokenSet, jaccard, normalize };
