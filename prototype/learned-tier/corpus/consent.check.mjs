// Standalone check for consent, provenance and de-identification helpers.
// Run with: node prototype/learned-tier/corpus/consent.check.mjs
import assert from "node:assert/strict";
import {
  validateConsentRecord, validateRowConsent, syntheticConsent, buildRowProvenance,
  findSecrets, redactPersonalData, screenRow, CONSENT_VERSION,
} from "./consent.mjs";

const validConsent = {
  subjectIdHash: "a".repeat(64),
  consentedAt: "2026-12-23",
  consentVersion: CONSENT_VERSION,
  purpose: "local labeller training",
  allowedUses: ["model-training", "evaluation"],
  deidentified: true,
  revocable: true,
};
assert.equal(validateConsentRecord(validConsent).valid, true);
assert.equal(validateConsentRecord({ ...validConsent, subjectIdHash: "raw-email@example.com" }).valid, false);
assert.equal(validateConsentRecord({ ...validConsent, allowedUses: ["evaluation"] }).valid, false);
assert.equal(validateConsentRecord({ ...validConsent, deidentified: false }).valid, false);
assert.equal(validateConsentRecord({ ...validConsent, revocable: false }).valid, false);

const syntheticRow = {
  text: "Add a task catalog to the panel.",
  provenance: buildRowProvenance({ origin: "test", templateId: "t", domain: "catalog", split: "test" }),
};
assert.equal(validateRowConsent(syntheticRow).valid, true);
assert.equal(syntheticRow.provenance.consent.version, CONSENT_VERSION);
assert.equal(validateRowConsent({ text: "x", provenance: {} }).valid, false);
assert.equal(validateRowConsent({ text: "x", provenance: { consent: { ...validConsent, kind: "subject-consent" } } }).valid, true);

assert.equal(findSecrets("api_key = sk-abcdefghijklmnopqrstuvwxyz").length > 0, true);
assert.deepEqual(findSecrets("Use the existing helper in src/api.ts."), []);
const redacted = redactPersonalData("Contact ada@example.com or 555-010-1234 from 10.0.0.2.");
assert.equal(redacted.text.includes("ada@example.com"), false);
assert.equal(redacted.text.includes("[email]"), true);
assert.equal(redacted.text.includes("[phone]"), true);
assert.equal(redacted.text.includes("[ip]"), true);

assert.equal(screenRow(syntheticRow).ok, true);
assert.equal(screenRow({ text: "token: abcdefgh12345678", provenance: syntheticRow.provenance }).ok, false);
assert.equal(screenRow({ text: "Valid sentence.", provenance: {} }).ok, false);
console.log("consent.check: ok");
