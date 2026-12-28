// Deterministic v4 label guards for constructive corpus templates.
// These reject the old label conventions before a fixture can be regenerated:
// UI-as-Surface, generic What changes there, failure/conditional co-labels,
// negation-as-negative requirements, missing test-code changes and empty examples.

const LABEL = {
  affected: "Affected area",
  capability: "Capability",
  conditional: "Conditional behaviour with result",
  failure: "Failure or exception behaviour",
  integration: "Integration point or new-code bound",
  negative: "Negative requirement or non-goal",
  performance: "Performance limit",
  resource: "Resource or cost limit",
  surface: "Surface",
  what: "What changes there",
  worked: "Worked example",
  test: "Named test or check",
};

const CODE_SURFACE_SLOT = /\{(?:component|component2|componentPath|componentPath2|helper|helperPath|surfacePath|surfacePath2)\}/;
const CODE_SURFACE_LITERAL = /\b(?:src\/|[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|rs|kt|swift|php|cs|sql|html|css|sh))\b/;
const CODE_SURFACE_WORD = /\b(?:handlers?|routes?|services?|modules?|classes|class|functions?|helpers?|components?)\b/i;
const CODE_CHANGE = /\b(?:column|schema|enum|field type|helper|function|module|component|algorithm|serializer|validator|parser|index|comparator|lookup|cache key|matcher|comparison|timestamp|loop|merge|pagination|calculation|query|class|service|route|handler|migration|table|type|implementation|assertion|fixture|json|object|string|test)\b/i;
const INTEGRATION_WIRING = /\b(?:existing|reuse|call|wire|route|through|via|inside|within|confine|new code|no new files|no new modules|extend|register|hook|build on|integrate|send a patch)\b/i;
const NO_RESULT = /(?:nothing matches|no [^.]*\bmatch(?:es)?\b|no [^.]*\bexist(?:s)?\b|\blist is empty\b|\bdate range is empty\b|\bempty search\b|cannot be found)/i;
const FAILURE_TEXT = /\b(?:fails?|failed|crashes?|unavailable|unreachable|malformed|invalid|rejects?|rejected|error|timeout|connection drops)\b/i;
const PRESERVATION_NEGATION = /\b(?:never delete existing|do not touch (?:the )?existing|must not rename existing|keep the existing [^.]* unchanged|never loses a draft)\b/i;
const EXAMPLE_MARKER = /^(?:for example|for instance|as a sample|as an example|example:|take |consider |as an illustration|to illustrate)/i;
const EXAMPLE_MECHANISM = /\b(?:because|after|which|yields|leaves only)\b/i;
const BARE_CHANGE_REQUEST = /^(?:fix|repair|update|change)\s+the\s+\{(?:area|surface)\}[^.]*\.?$/i;
const EFFECTIVE_CLAUSE = /\b(?:so|let users|supports?|to (?:show|support|filter|validate|let|use))\b/i;
const TEST_CODE_CHANGE = /\b(?:add|write|create|introduce|replace|cover|pin)\b[^.]*\btest\b|\btest\b[^.]*\b(?:covers|checks|verifies|pins|exercises)\b/i;
const BARE_TEST_COMMAND = /^(?:run|execute|npm)\b/i;

export function v4TemplateViolations(entries) {
  const issues = [];
  for (const { key, text, labels } of entries) {
    const has = (label) => labels.includes(label);
    const add = (message) => issues.push(`${key}: ${message}`);
    const surfaceNamed = CODE_SURFACE_SLOT.test(text) || CODE_SURFACE_LITERAL.test(text) || CODE_SURFACE_WORD.test(text);

    if (has(LABEL.surface) && !surfaceNamed) add("Surface requires a code file, path, component, module, helper or unit");
    if (has(LABEL.what)) {
      if (BARE_TEST_COMMAND.test(text)) add("a bare test command cannot be What changes there");
      if (has(LABEL.test) && !/\btest\b/i.test(text)) add("test-code What changes there needs a named test");
      if (!has(LABEL.test) && !surfaceNamed && !CODE_CHANGE.test(text)) add("What changes there needs a concrete code-level change");
    }
    if (has(LABEL.test) && has(LABEL.what) && !TEST_CODE_CHANGE.test(text)) add("Named test + What changes there requires a concrete test-code change");
    if (has(LABEL.integration) && !INTEGRATION_WIRING.test(text)) add("Integration point requires wiring or an explicit new-code bound");
    if (has(LABEL.failure) && has(LABEL.conditional)) add("failure/exception branch must not automatically co-label Conditional behaviour with result");
    if (has(LABEL.conditional) && FAILURE_TEXT.test(text)) add("failure or exception text cannot carry Conditional behaviour with result");
    if (NO_RESULT.test(text)) {
      if (!has(LABEL.failure)) add("no-match or empty-result path requires Failure or exception behaviour");
      if (has(LABEL.conditional)) add("no-match or empty-result path cannot carry Conditional behaviour with result");
    }
    if (has(LABEL.negative) && PRESERVATION_NEGATION.test(text)) add("preservation negation belongs to Contextual invariant, not Negative requirement");
    if (has(LABEL.worked) && (!EXAMPLE_MARKER.test(text) || !EXAMPLE_MECHANISM.test(text))) add("Worked example needs a sample, mechanism and result");
    if (has(LABEL.performance) && /\b(?:memory|MB)\b/i.test(text)) add("memory bounds belong to Resource or cost limit");
    if (has(LABEL.capability) && BARE_CHANGE_REQUEST.test(text) && !EFFECTIVE_CLAUSE.test(text)) add("bare Fix or Update request cannot state Capability");
  }
  return issues;
}

export function assertV4TemplateLabels(entries) {
  const issues = v4TemplateViolations(entries);
  if (issues.length) {
    throw new Error(`v4 template label guard failed (${issues.length}):\n- ${issues.join("\n- ")}`);
  }
  return entries.length;
}
