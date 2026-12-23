// Consent, provenance and de-identification for learned-tier corpus rows.
// Synthetic rows are repository-authored and contain no personal data.
// Real prompt rows require a validated consent record and pass de-identification.

export const CONSENT_VERSION = "consent-v1";
export const CORPUS_SOURCE_VERSION = "realistic-corpus-v2";

export const REQUIRED_CONSENT_FIELDS = Object.freeze([
  "subjectIdHash",
  "consentedAt",
  "consentVersion",
  "purpose",
  "allowedUses",
  "deidentified",
  "revocable",
]);

const SHA256_HEX = /^[a-f0-9]{64}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/;

/** Validate one real-data consent record. Returns every problem, never throws. */
export function validateConsentRecord(record) {
  const errors = [];
  if (!record || typeof record !== "object") {
    return { valid: false, errors: ["consent record must be an object"] };
  }
  for (const field of REQUIRED_CONSENT_FIELDS) {
    if (record[field] === undefined || record[field] === null || record[field] === "") {
      errors.push(`missing field: ${field}`);
    }
  }
  if (record.subjectIdHash && !SHA256_HEX.test(record.subjectIdHash)) {
    errors.push("subjectIdHash must be a 64-character hex digest");
  }
  if (record.consentedAt && !ISO_DATE.test(record.consentedAt)) {
    errors.push("consentedAt must be an ISO date or timestamp");
  }
  if (record.consentVersion && typeof record.consentVersion !== "string") {
    errors.push("consentVersion must be a string");
  }
  if (record.purpose && typeof record.purpose !== "string") {
    errors.push("purpose must be a string");
  }
  if (!Array.isArray(record.allowedUses) || !record.allowedUses.includes("model-training")) {
    errors.push("allowedUses must include model-training");
  }
  if (record.deidentified !== true) {
    errors.push("deidentified must be true");
  }
  if (record.revocable !== true) {
    errors.push("revocable must be true");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Validate the consent basis of one corpus row. Synthetic rows carry a fixed
 * repository-owned basis; real rows carry a per-subject consent record.
 */
export function validateRowConsent(row) {
  const consent = row?.provenance?.consent;
  if (!consent || typeof consent !== "object") {
    return { valid: false, errors: ["row has no consent record"] };
  }
  if (consent.kind === "synthetic-owned") {
    if (consent.version !== CONSENT_VERSION) return { valid: false, errors: ["unexpected synthetic consent version"] };
    if (consent.personalData !== false) return { valid: false, errors: ["synthetic consent must state personalData: false"] };
    if (consent.license !== "MIT") return { valid: false, errors: ["synthetic consent must state the MIT license"] };
    return { valid: true, errors: [] };
  }
  if (consent.kind === "subject-consent") {
    return validateConsentRecord(consent);
  }
  return { valid: false, errors: [`unknown consent kind: ${String(consent.kind)}`] };
}

export function syntheticConsent() {
  return {
    kind: "synthetic-owned",
    version: CONSENT_VERSION,
    personalData: false,
    license: "MIT",
    basis: "Repository-authored synthetic text generated from domain packs and templates; no real user prompt or personal data.",
  };
}

export function buildRowProvenance({ origin, templateId, domain, split }) {
  return {
    sourceKind: "synthetic",
    origin,
    templateId,
    domain,
    split,
    consent: syntheticConsent(),
  };
}

const SECRET_PATTERNS = [
  /(?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*["']?[A-Za-z0-9_\-]{8,}/i,
  /\bsk-[A-Za-z0-9]{20,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /-----BEGIN [A-Z ]+PRIVATE KEY-----/,
];

const PII_PATTERNS = [
  { kind: "email", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: "[email]" },
  { kind: "phone", re: /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]\d{4}(?!\d)/g, replacement: "[phone]" },
  { kind: "ipv4", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, replacement: "[ip]" },
];

/** Find secret-like strings. Corpus rows must contain none. */
export function findSecrets(text) {
  const value = String(text ?? "");
  const hits = [];
  for (const re of SECRET_PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of value.matchAll(g)) hits.push(m[0]);
  }
  return hits;
}

/** Replace personal identifiers with neutral placeholders. Returns the redactions made. */
export function redactPersonalData(text) {
  let value = String(text ?? "");
  const redactions = [];
  for (const { kind, re, replacement } of PII_PATTERNS) {
    const g = new RegExp(re.source, re.flags);
    value = value.replace(g, (match) => {
      redactions.push({ kind, match });
      return replacement;
    });
  }
  return { text: value, redactions };
}

/** Screen one ingested row. Rejects secrets, empty text and missing consent. */
export function screenRow(row) {
  const issues = [];
  const text = String(row?.text ?? "").trim();
  if (!text) issues.push("empty text");
  const secrets = findSecrets(text);
  if (secrets.length) issues.push(`secret-like text found: ${secrets.length}`);
  const consent = validateRowConsent(row);
  if (!consent.valid) issues.push(...consent.errors);
  return { ok: issues.length === 0, issues, secrets };
}
