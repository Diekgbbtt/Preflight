// Throwaway rule-tier orchestrator over the layered rubric.
// Pure and deterministic: no model calls, no persistence, no production wiring.
import * as P from "./signals.mjs";
import { shadowNote } from "./lexicon.mjs";
import {
  RUBRIC_VERSION, DETAIL_KEYS, LABEL_KEYS, TOP_WEIGHTS, LEAF_BUCKETS, ALL_LEAVES,
  promptHash, countLeaves, deriveDetails, deriveTops, weightedTotal, levelForScore,
  rankMissingLeaves, canonicalLeafLabel,
} from "./rubric.mjs";
import { detectLeaves, findPathRefs, findIdentifiers } from "./detectors.mjs";

const CLAIMED_THRESHOLD_SCORE = 65;

function findAll(text, re) {
  const out = [];
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  g.lastIndex = 0;
  for (const m of text.matchAll(g)) {
    const value = m[1] ?? m[0];
    const offset = m[0].indexOf(value);
    const start = m.index + Math.max(0, offset);
    out.push({ text: value, matched: m[0], start, end: start + value.length });
  }
  return out;
}

function guardFindings(text) {
  const findings = [];
  const secretMatches = P.SECRETS.flatMap((re) => findAll(text, re));
  for (const m of secretMatches) {
    findings.push({
      rule: "secret",
      category: "privacy",
      severity: "error",
      message: "This looks like a secret or password. Remove it before sending.",
      range: { start: m.start, end: m.end },
    });
  }
  return { findings, secretMatches };
}

function buildLexiconState(text, labels, matches) {
  const notes = [];
  const seen = new Set();
  const details = [];
  for (const m of matches) {
    const shadow = m.detail && m.leaf
      ? canonicalLeafLabel(m.leaf)
      : null;
    const detail = m.detail ?? shadow?.detail ?? null;
    const leaf = m.leaf ?? shadow?.label ?? null;
    const detected = !!(detail && leaf && labels[detail]?.includes(leaf));
    const dependentAbsenceSignal = m.absentWhenMatched;
    details.push({
      shadows: m.shadows,
      detail,
      leaf,
      phrase: m.entry.phrase,
      matched: m.range.text,
      range: { start: m.range.start, end: m.range.end },
      absentWhenMatched: dependentAbsenceSignal,
      detected,
    });
    // Detected-leaf absence gates the note; the shadow must resolve to a canonical leaf.
    if (detected || !detail || !leaf) continue;
    const base = shadowNote(m.shadows, m.range.text);
    if (!base) continue;
    if (seen.has(base.message)) continue;
    seen.add(base.message);
    notes.push({
      ...base,
      shadows: m.shadows,
      detail,
      leaf,
      phrase: m.entry.phrase,
      matched: m.range.text,
      range: { start: m.range.start, end: m.range.end },
    });
  }
  return { details, notes };
}

/**
 * Deterministic layered-rubric pre-check. Returns the full layered state without a model call.
 * `shouldClarify` is true on a hard block (secret) or a score below 65.
 */
export function analyzeLayered(rawText) {
  const text = String(rawText ?? "");
  const detected = detectLeaves(text);
  const labels = detected.labels;
  const counts = countLeaves(labels);
  const details = deriveDetails(labels);
  const tops = deriveTops(labels);
  const score = weightedTotal(tops);
  const assessedBuckets = LABEL_KEYS;
  const missing = rankMissingLeaves({ labels, details, tops, assessedBuckets });
  const lexicon = buildLexiconState(text, labels, detected.lexiconMatches);
  const guardsFound = guardFindings(text);
  const paths = findPathRefs(text);
  const identifiers = findIdentifiers(text);
  const riskMatches = findAll(text, P.RISK);
  const placeholders = findAll(text, P.PLACEHOLDER);
  const hasSecret = guardsFound.secretMatches.length > 0;
  const skipped = P.SKIP_MARKER.test(text);
  const trivial = P.TRIVIAL.test(text);
  const question = P.QUESTION.test(text);
  const findings = [...guardsFound.findings, ...lexicon.notes];

  const signalCounts = {};
  for (const e of detected.evidence) {
    signalCounts[e.signal] = (signalCounts[e.signal] ?? 0) + 1;
  }

  return {
    promptHash: promptHash(text),
    rubricVersion: RUBRIC_VERSION,
    labels,
    evidence: detected.evidence,
    leafCounts: counts.details,
    details,
    proofKinds: counts.proofKinds,
    tops,
    score,
    level: levelForScore(score),
    assessedBuckets,
    missing,
    unknownLeaves: counts.unknown,
    lexicon: {
      matches: lexicon.details,
      notes: lexicon.notes,
      suppressed: lexicon.details.filter((d) => d.detected).length,
    },
    lexiconNotes: lexicon.notes,
    findings,
    signals: {
      leafEvidenceCount: detected.evidence.length,
      bySignal: signalCounts,
      lexiconMatches: lexicon.details.length,
      paths: paths.map((p) => p.text),
      identifiers: identifiers.map((i) => i.text),
      riskMatches: riskMatches.map((r) => r.text),
      placeholders: placeholders.map((p) => p.text),
    },
    guards: {
      hasSecret,
      skipped,
      trivial,
      question,
      secretMatches: guardsFound.secretMatches.map((m) => ({ text: m.text, range: { start: m.start, end: m.end } })),
      riskMatches: riskMatches.length,
      placeholderCount: placeholders.length,
    },
    hardBlock: hasSecret,
    shouldClarify: hasSecret || score < CLAIMED_THRESHOLD_SCORE,
  };
}

/** Apply a deterministic label perturbation to a clean layered map; mirrors perturbDraftMap for stress rows. */
export function perturbRuleState(map, mode, seed) {
  const next = {
    ...map,
    labels: Object.fromEntries(LABEL_KEYS.map((k) => [k, [...(map.labels[k] ?? [])]])),
    evidence: [...map.evidence],
  };
  let s = (seed >>> 0) || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  const present = [];
  for (const bucket of LABEL_KEYS) for (const leaf of next.labels[bucket]) present.push([bucket, leaf]);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  if (mode === "detail_swap" && present.length > 0) {
    const [bucket, leaf] = pick(present);
    const other = DETAIL_KEYS.find((d) => d !== bucket) ?? "systemContext";
    next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
    const targetLeaf = LEAF_BUCKETS.find((b) => b.bucket === other).leaves.find((l) => !l.conditional)
      ?? LEAF_BUCKETS.find((b) => b.bucket === other).leaves[0];
    if (!next.labels[other].includes(targetLeaf.label)) next.labels[other].push(targetLeaf.label);
  } else if (mode === "part_drop" && present.length > 0) {
    const [bucket, leaf] = pick(present);
    next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
  } else if (mode === "threshold_noise") {
    if (present.length > 0 && rnd() < 0.5) {
      const [bucket, leaf] = pick(present);
      next.labels[bucket] = next.labels[bucket].filter((l) => l !== leaf);
    } else {
      const missingLeaves = map.missing.filter((m) => !next.labels[m.detail].includes(m.leaf));
      if (missingLeaves.length > 0) {
        const hit = pick(missingLeaves);
        next.labels[hit.detail].push(hit.leaf);
      }
    }
  } else if (mode === "false_present") {
    const missingLeaves = map.missing.filter((m) => !next.labels[m.detail].includes(m.leaf));
    if (missingLeaves.length > 0) {
      const hit = pick(missingLeaves);
      next.labels[hit.detail].push(hit.leaf);
    }
  }

  const counts = countLeaves(next.labels);
  const details = deriveDetails(next.labels);
  const tops = deriveTops(next.labels);
  next.leafCounts = counts.details;
  next.details = details;
  next.proofKinds = counts.proofKinds;
  next.tops = tops;
  next.score = weightedTotal(tops);
  next.level = levelForScore(next.score);
  next.missing = rankMissingLeaves({
    labels: next.labels,
    details,
    tops,
    assessedBuckets: map.assessedBuckets,
  });
  return next;
}

export { RUBRIC_VERSION, DETAIL_KEYS, LABEL_KEYS, TOP_WEIGHTS, LEAF_BUCKETS, ALL_LEAVES };
