// Throwaway deterministic leaf detectors for the standalone rule-tier prototype.
// Signals come from the mirrored pattern lists, paths/identifiers/components, the
// rubric definitions and the ambiguous-noun lexicon absence signals. No tuning on
// the evaluation fixtures and no model calls.
import * as P from "./signals.mjs";
import { lexiconMatches } from "./lexicon.mjs";
import { ALL_LEAVES, LABEL_KEYS, emptyLabels } from "./rubric.mjs";

function freshRegex(re) {
  return new RegExp(re.source, re.flags.replace(/g/g, ""));
}

function matchFirst(text, patterns, signal = "pattern") {
  let best = null;
  for (const re of patterns) {
    const m = freshRegex(re).exec(text);
    if (!m) continue;
    const hit = { signal, matched: m[0], start: m.index, end: m.index + m[0].length };
    if (!best || hit.start < best.start) best = hit;
  }
  return best;
}

function findAll(text, re) {
  const out = [];
  const global = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  global.lastIndex = 0;
  for (const m of text.matchAll(global)) {
    const value = m[1] ?? m[0];
    const offset = m[0].indexOf(value);
    const start = m.index + Math.max(0, offset);
    out.push({ text: value, matched: m[0], start, end: start + value.length });
  }
  return out;
}

export function findPathRefs(text) {
  const refs = [];
  for (const re of [P.FILE_REF, P.DIR_REF]) {
    for (const m of findAll(text, re)) {
      if (P.NOT_FILES.has(m.text.toLowerCase())) continue;
      if (refs.some((r) => m.start < r.end && r.start < m.end)) continue;
      refs.push({ text: m.text, start: m.start, end: m.end, kind: "path" });
    }
  }
  return refs;
}

export function findIdentifiers(text) {
  return P.IDENTIFIERS.flatMap((re) => findAll(text, re)).filter((m) => !P.NOT_IDENTIFIERS.has(m.text));
}

const AREA_NOUNS = /\b(?:pages?|screens?|views?|panels?|forms?|dialogs?|modals?|buttons?|fields?|inputs?|menus?|headers?|footers?|sidebars?|navbars?|lists?|tables?|cards?|tabs?|sections?|widgets?|components?|modules?|services?|apis?|endpoints?|routes?|functions?|methods?|classes?|scripts?|commands?|clis?|hooks?|configs?|tests?|docs?|documentation|readmes?|schemas?|databases?|dbs?|queries|pipelines?|workflows?|apps?|applications?|websites?|sites?|shops?|stores?|dashboards?|profiles?|settings?|search|results?|catalogues?|catalogs?|reviews?|answers?|questions?|histories|history|suggestions?|rules?|prompts?|requests?|examples?|drop[- ]?downs?|editors?|sessions?|contexts?|records?|data|storage|renderers?|parsers?|validations?|auth|login|checkout|carts?|uploads?|notifications?|emails?|messages?|features?|flows?|backends?|frontends?|clients?|servers?|reports?|summaries|banners?|queues?|indexes?|indices|workspaces?|tasks?|controls?)\b/i;

const COMPONENT = P.COMPONENT_WORDS;

const PATH_SURFACE = /(?:^|[\s`'"(])(?:@?[\w.-]+\/)*[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|rs|kt|swift|php|cs|c|cpp|h|hpp|sql|sh|bash|html|css|scss|json|ya?ml|toml|md|mdx|txt)\b/;

const D = {
  affectedArea: {
    detail: "systemContext",
    label: "Affected area",
    patterns: [AREA_NOUNS, COMPONENT],
    signal: "area-noun",
  },
  sourceOfTruth: {
    detail: "systemContext",
    label: "Source of truth",
    patterns: [
      /\b(?:issue|ticket|bug|pr|pull request)\s*#?\d+\b/i,
      /(?:^|\s)#\d+\b/,
      /\b(?:design doc(?:ument)?|spec(?:ification)?|benchmark|readme|documentation|rfc|adr|requirements? doc(?:ument)?|source of truth)\b/i,
      /\b(?:according to|as (?:stated|described|specified) in|per (?:the )?(?:doc|spec|design|benchmark|issue|ticket)|settled (?:by|in))\b/i,
    ],
    signal: "reference-pattern",
  },
  workflowPosition: {
    detail: "systemContext",
    label: "Workflow position",
    patterns: [
      /\b(?:after|before|when|whenever|once|while|during|until|every time|each time)\b/i,
      /\b(?:on (?:save|load|submit|success|failure|edit|deploy|start|open)|next (?:review|rewrite|step|run|task)|afterwards|trigger(?:ed)? (?:by|when)|following a)\b/i,
    ],
    signal: "temporal-pattern",
  },
  platformFact: {
    detail: "systemContext",
    label: "Platform or environment fact",
    patterns: [
      /\b(?:vite|react|vue|angular|svelte|next\.?js|node(?:\.js)?|deno|bun|python|typescript|javascript|java|golang|rust|ruby|php|swift|kotlin|browser|server[- ]?side|client[- ]?side|web app|mobile app|ios|android|macos|windows|linux|docker|kubernetes|lambda|vercel|netlify|indexeddb|localstorage|postgres|mysql|sqlite|mongodb)\b/i,
      /\b(?:runtime|framework|language version|device|deployment setting|deployed to|runs? on|runs? in the browser)\b/i,
    ],
    signal: "platform-pattern",
  },
  scaleFact: {
    detail: "systemContext",
    label: "Scale or load fact",
    patterns: [
      /\b(?:thousands?|millions?|billions?|per (?:second|minute|hour|day|week|month)|daily|hourly|concurrent(?:ly)?|at scale|throughput|volume of)\b/i,
      /\b(?:up to\s+)?\d[\d,]*\s+(?:users|rows|records|requests|items|tasks)\b/i,
    ],
    signal: "scale-pattern",
  },
  termDefinition: {
    detail: "systemContext",
    label: "Term definition",
    patterns: [
      /\b(?:means?|refers? to|is defined as|stands for|by\s+["']?[\w -]+["']?\s+I mean)\b/i,
    ],
    signal: "definition-pattern",
  },

  currentBehaviour: {
    detail: "taskContext",
    label: "Current behaviour or existing parts",
    patterns: [
      /\b(?:existing|currently|current|today|already|right now|at the moment|presently|previously|old|loaded|resum(?:e|es)|restor(?:e|es|ed)|builds? on|built on|carry(?:ing)? the old|stays? the single place|keeps? (?:its|the) behaviou?r|works? today|as today)\b/i,
    ],
    signal: "current-pattern",
  },
  contextualInvariant: {
    detail: "taskContext",
    label: "Contextual invariant",
    patterns: [
      /\b(?:keep|keeps|keeping|kept|stays?|remains?|still|unchanged|must (?:keep|continue|remain|stay)|continues? to|preserves?|preserved|retains?|retained|pin(?:ned)?|must not change|does not change|do not change)\b/i,
    ],
    signal: "invariant-pattern",
  },
  observedEvidence: {
    detail: "taskContext",
    label: "Observed problem evidence",
    patterns: [
      /\b(?:stack trace|traceback|line \d+|steps to reproduce|repro(?:duce|duction)?\b|expected .{1,30} but (?:got|received)|actual .{1,30} expected|screenshot|log(?:s)? show|error message|threw|throws?)\b/i,
      /\b[A-Z][a-z]+(?:Error|Exception)\b/,
      /\bE[A-Z]{3,}\b/,
    ],
    signal: "evidence-pattern",
  },
  statedAssumption: {
    detail: "taskContext",
    label: "Stated assumption",
    patterns: [
      /\b(?:assum(?:e|es|ed|ing|ption)|assuming|given that|suppose|presumably|let'?s say|if we assume)\b/i,
    ],
    signal: "assumption-pattern",
  },
  negativeRequirement: {
    detail: "taskContext",
    label: "Negative requirement or non-goal",
    patterns: [
      /\b(?:never|must not|mustn'?t|do not|don'?t|should not|shouldn'?t|not while|not required|out of scope|excluded|without)\b/i,
      /\bno\s+(?:longer|browser\s+alerts?|alerts?|pop[- ]?ups?|placeholders?|new\s+\w+|other)\b/i,
      /\bnot\s+\w+ing\b/i,
    ],
    signal: "negative-pattern",
  },

  capability: {
    detail: "functional",
    label: "Capability",
    patterns: [
      /\b(?:add|adds|remove|removes|delete|deletes|rename|renames|create|creates|implement|implements|write|writes|extract|extracts|move|moves|replace|replaces|migrate|migrates|convert|converts|split|splits|merge|merges|install|configure|set up|upgrade|document|debug|explain|translate|port|validate|parse|cache|paginate|sort|filter|filters|expose|return|returns|throw|log|catch|wrap|inline|deduplicate|revert|generate|build|deploy|test|fix|fixes|improve|improves|enhance|enhances|optimi[sz]e|clean up|refactor|make|makes|show|shows|hide|hides|display|displays|send|sends|fetch|store|stores|save|saves|load|loads|call|calls|use|uses|switch|keep|keeps|start|starts|stop|stops|block|blocks|allow|allows|prevent|prevents|limit|limits|list|lists|count|counts|resume|resumes|restore|restores|fold|folds|cut|cuts|measure|measures|ship|ships|rewrite|rewrites|amend|amending|deleting|picking|submitting|answering|editing|match|matches|find|finds|appear|appears|change|changes|update|updates|control|controls|check|checks)\b/i,
    ],
    signal: "action-verb",
  },
  beneficiary: {
    detail: "functional",
    label: "Beneficiary or applicability",
    patterns: [
      /\bfor (?:the )?(?:user|users|customer|customers|admin|visitor|member|owner|guest|editor|reviewer|operator)\b/i,
      /\b(?:user|users|customer|customers|admin|admins)s? (?:can|should|cannot|must)\b/i,
      /\b(?:lets?|allows?|enables?) (?:the )?(?:user|users|system)\b/i,
      /\b(?:when (?:the )?(?:user|nothing|a|an|saving|picking|typing|they)|whenever|if (?:the )?user)\b/i,
    ],
    signal: "beneficiary-pattern",
  },
  inputOutputContract: {
    detail: "functional",
    label: "Input-output contract",
    patterns: [
      /:\s+\S/,
      /\b(?:when|if|until|on (?:success|failure|save)|after|once)\b[^.;\n]{1,120},?[^.;\n]{0,60}\b(?:show|shows|display|displays|keep|keeps|send|sends|remove|removes|abort|aborts|retry|retries|restore|restores|open|opens|leave|leaves|consume|consumes|block|blocks|allow|allows|omit|omits|hide|hides|appear|appears|filter|filters|load|loads|stay|stays|record|records|rewrite|rewrites|reopen|reopens|become|becomes)\b/i,
      /\b(?:show|shows|display|displays|keep|keeps|send|sends|remove|removes|abort|aborts|retry|retries|restore|restores|open|opens|leave|leaves|consume|consumes|block|blocks|allow|allows|omit|omits|hide|hides|appear|appears|filter|filters|load|loads|stay|stays|record|records|rewrite|rewrites|reopen|reopens|become|becomes)\b[^.;\n]{0,100}\b(?:when|if|until|after|once|only after|not while|never while)\b/i,
      /\b(?:only (?:after|when|if|for|the|changed|that|one)|not while|never while|never\s+(?:product|searches?|sent|searched|invent))\b/i,
      /\b(?:that|which)\s+(?:lists|resumes?|restores?|rewrites?|reopens?|removes?|consumes?|sends?|shows?|displays?|hides?|filters?|matches?|finds?|starts?|keeps?|stays?|appears?|aborts?|retries?|leaves?|becomes?|omits?|includes?|carries?)\b/i,
      /\b(?:the|a|an|it|they|this|that|each|every|amending|deleting|submitting|picking|stored|records|questions?|answers?|panel|catalog|drop-down|form|field|error|message|validation|prompt|review|rewrite|session|view|list|examples?)\b[^.;\n]{0,70}\b(?:lists|resumes?|restores?|rewrites?|reopens?|removes?|consumes?|sends?|shows?|displays?|hides?|filters?|matches?|finds?|starts?|keeps?|stays?|appears?|aborts?|retries?|leaves?|becomes?|omits?|includes?|carries?)\b/i,
    ],
    signal: "contract-pattern",
  },
  workedExample: {
    detail: "functional",
    label: "Worked example",
    patterns: [
      /\b(?:for example|for instance|e\.g\.|such as|sample|worked example|example:)\b/i,
      /["“][^"”\n]{1,60}["”]\s+(?:finds?|shows?|displays?|returns?|appears?)\b/i,
    ],
    signal: "example-pattern",
  },
  precedenceRule: {
    detail: "functional",
    label: "Precedence or tie-break rule",
    patterns: [
      /\b(?:instead of|rather than|prefer(?:s|red)?|fallback|otherwise|tie[- ]?break|tie|first|ahead of|priority|prioriti[sz]e|only after|until|starts? (?:filtering )?at|zero or one|newest (?:activity )?first|oldest first)\b/i,
    ],
    signal: "precedence-pattern",
  },
  failureBehaviour: {
    detail: "functional",
    label: "Failure or exception behaviour",
    patterns: [
      /\b(?:if|when|on|upon|unless)\b[^.;\n]{0,100}\b(?:fail(?:s|ed|ure)?|error|invalid|empty|missing|nothing matches|no match|timeout|crash|abort|retry|rejects?|throws?|exception)\b/i,
      /\b(?:failed?|failure|invalid form|error message|retry button|fallback|exception|aborts?|aborted|catch(?:es)?)\b/i,
    ],
    signal: "failure-pattern",
  },

  performanceLimit: {
    detail: "nonFunctional",
    label: "Performance limit",
    patterns: [
      /\b(?:latency|response time|load time|render time|within|under|faster than|slower than|at most)\b[^.;\n]{0,40}\b(?:\d+|one|two|three|four|five|ten|half a)\s*(?:ms|millisecond|second|minute|s)\b/i,
      /\b\d+(?:\.\d+)?\s*(?:ms|milliseconds?)\b/i,
    ],
    signal: "performance-pattern",
  },
  securityObligation: {
    detail: "nonFunctional",
    label: "Security, privacy or safety obligation",
    patterns: [
      /\b(?:authenticat\w*|authori[sz]\w*|auth\b|password|secret|token|encrypt\w*|sanitiz\w*|injection|permission|role[- ]based|privacy|pii|csrf|xss|access control|threat|harm prevention)\b/i,
    ],
    signal: "security-pattern",
  },
  accessibilityObligation: {
    detail: "nonFunctional",
    label: "Accessibility obligation",
    patterns: [
      /\b(?:keyboard|screen[- ]?reader|contrast|aria(?:-[a-z]+)?|alt text|focus (?:ring|state|order)|tab order|accessible|wcag)\b/i,
    ],
    signal: "accessibility-pattern",
  },
  usabilityObligation: {
    detail: "nonFunctional",
    label: "Usability or output-limit obligation",
    patterns: [
      /\b(?:at most|no more than|up to|max(?:imum)?|limit(?:ed)? to|no longer than|length|concise|wording|format(?:ted)?|language|plain text|truncate|ellipsis)\b[^.;\n]{0,40}\b(?:\d|words?|characters?|lines?|chars?|sentences?|items?)\b/i,
      /\b(?:readable|readability|legible|unambiguous)\b/i,
    ],
    signal: "usability-pattern",
  },
  compatibilityObligation: {
    detail: "nonFunctional",
    label: "Compatibility or portability obligation",
    patterns: [
      /\b(?:cross[- ]browser|browsers?|versions?|backwards? compatible|backwards? compatibility|portable|portability|ios|android|macos|windows|linux|chrome|firefox|safari|edge|mobile|desktop|indexeddb|stored data formats?|legacy (?:data|records?)|old (?:field|records?))\b/i,
    ],
    signal: "compatibility-pattern",
  },
  determinismObligation: {
    detail: "nonFunctional",
    label: "Consistency or determinism obligation",
    patterns: [
      /\b(?:deterministic|idempotent|same input|same result|same output|same order|consistent(?:ly)?|stable|across runs|repeatable|no answers? cross)\b/i,
    ],
    signal: "determinism-pattern",
  },
  scalabilityObligation: {
    detail: "nonFunctional",
    label: "Scalability or capacity obligation",
    patterns: [
      /\b(?:scale|scalab\w*|capacity|concurrent|throughput|per second|per minute|per day|thousands|millions|users at once|growth|grow to)\b/i,
    ],
    signal: "scalability-pattern",
  },
  resourceLimit: {
    detail: "nonFunctional",
    label: "Resource or cost limit",
    patterns: [
      /\b(?:tokens?|memory|cpu|budget|cost|billing|quota|rate limit|calls? per|megabytes?|gigabytes?)\b/i,
    ],
    signal: "resource-pattern",
  },
  monitoringObligation: {
    detail: "nonFunctional",
    label: "Monitoring or observability obligation",
    patterns: [
      /\b(?:logging|logs?|metrics?|traces?|telemetry|alerting|monitoring|observability|emit(?:s|ted)? (?:an? )?event)\b/i,
    ],
    signal: "monitoring-pattern",
  },

  surface: {
    detail: "target",
    label: "Surface",
    patterns: [AREA_NOUNS, COMPONENT, PATH_SURFACE],
    signal: "surface-pattern",
  },
  whatChangesThere: {
    detail: "target",
    label: "What changes there",
    patterns: [
      /\b(?:add|adds|remove|removes|delete|deletes|rename|renames|create|creates|update|updates|change|changes|replace|replaces|move|moves|convert|converts|show|shows|display|displays|hide|hides|send|sends|store|stores|save|saves|load|loads|fetch|fetches|sort|sorts|fold|folds|cut|cuts|measure|measures|ship|ships|rewrite|rewrites|record|records|resume|resumes|restore|restores|start|starts|stop|stops|stops|block|blocks|allow|allows|return|returns|expose|exposes|validate|validates|implement|implements|write|writes|extract|extracts|split|splits|merge|merges|install|installs|configure|configures|document|documents|keep|keeps|amend|amending|deleting|picking|submitting|editing)\b/i,
      /\bmake\s+(?:the\s+|a\s+|an\s+|this\s+|that\s+)?[\w\s&/'-]{1,60}?\s+(?:survive|better|work|cleaner|faster|nicer|simpler|available|readable|answerable|skippable|possible|consistent|deterministic|robust|reliable|safe|secure|accessible|clear)\b/i,
    ],
    signal: "change-pattern",
  },
  integrationPoint: {
    detail: "target",
    label: "Integration point or new-code bound",
    patterns: [
      /\b(?:in|within|from|through|via|using|under)\s+(?:the\s+)?(?:existing\s+)?(?:[\w-]+\s+){0,3}(?:src\/[\w./-]+|[\w-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|rs|css|html|json|md)|api\/[\w/-]+|helpers?|endpoint|module|service|component|function|class|hook)\b/i,
      /\b(?:new file|no new files|only in|bounded to|helper in|live in|defined in|exported from|imported from|integrat(?:e|es|ed|ion) (?:with|into|through)|hook into|wired into|extends? the existing)\b/i,
      /\b(?:existing|helpers?|function|component|module|service|endpoint|hook)\b[^.;\n]{0,60}\b(?:src\/[\w./-]+|[\w-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|rs))\b/i,
      /\b(?:src\/[\w./-]+|[\w-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rb|java|rs))\b[^.;\n]{0,40}\b(?:helpers?|function|component|module|service|endpoint|hook|live|exists?)\b/i,
    ],
    signal: "integration-pattern",
  },
  enumeratedPlaces: {
    detail: "target",
    label: "Enumerated places",
    patterns: [
      /\b(?:each|both|every|the following|these (?:places|files|components|pages)|list of)\b[^.;\n]{0,60}\b(?:places?|files?|components?|pages?|screens?|views?|modules?|endpoints?|fields?|buttons?|rows?|controls?)\b/i,
      /\b(?:several|multiple|two|three|four)\s+(?:places?|files?|components?|pages?|screens?|views?|modules?|endpoints?)\b/i,
    ],
    signal: "enumeration-pattern",
  },
  disambiguatedReference: {
    detail: "target",
    label: "Disambiguated reference",
    patterns: [
      /\b(?:not (?:the|that) [\w-]+ but|instead of|rather than|as opposed to|the (?:one|file|page|component|form|view) (?:in|at|on|near)|the other one|near neighbour)\b/i,
    ],
    signal: "disambiguation-pattern",
  },

  crossComponentConsequence: {
    detail: "consequents",
    label: "Named cross-component consequence",
    patterns: [
      /\b(?:upstream|downstream|other components?|cross-component|blast radius|side effects?)\b/i,
      /\b(?:leaves?|crosses?|consumes?|affects?|invalidates?|breaks?|propagates?)\b[^.;\n]{0,60}\b(?:the\s+)?(?:[\w-]+\s+){0,2}(?:view|context|history|panel|component|module|service|api|database|table|disk|session|review|rewrite|findings|tests?|records?)\b/i,
      /\b(?:events?|questions?|reviews?|records?|files?|entries|rows)\b[^.;\n]{0,80}\b(?:removed from disk|deleted from disk|written to|sent to|stored in|removed from|copied to|migrated to)\b/i,
      /\b(?:so|therefore)\b[^.;\n]{0,80}\b(?:leaves?|reopens?|becomes?|consumes?|affects?|updates?|invalidates?|breaks?|drops?)\b[^.;\n]{0,60}\b(?:context|history|panel|view|component|module|service|api|database|table|disk|review|rewrite|findings|session)\b/i,
    ],
    signal: "consequence-pattern",
  },
  decisionSettled: {
    detail: "consequents",
    label: "Decision settled or delegated",
    patterns: [
      /\b(?:yours? to choose|up to you|you (?:may |can )?(?:choose|decide|pick)|at your discretion|use your (?:judgement|judgment)|agent (?:should|must|may) (?:choose|decide)|delegated|I(?:'ve| have)? decided|decision is|settled|must use|only use|use only|must not use|never use|no new (?:dependencies|files|libraries)|fixed (?:to|at|as)|specified (?:as|to)|exactly (?:that|the)|only the fields?|nothing runs automatically)\b/i,
    ],
    signal: "decision-pattern",
  },
  workOrder: {
    detail: "consequents",
    label: "Work order",
    patterns: [
      /\bfirst\b[^.;\n]{0,120}\b(?:then|next|after(?:wards)?|before)\b/i,
      /\b(?:start|begin|measure|plan|investigate|research|probe)\b[^.;\n]{0,120}\b(?:first|then|before)\b/i,
      /\bstep\s*\d|\bin order\b|\b(?:before|after) (?:you )?(?:cut|ship|deploy|implement|measuring|changing)\b/i,
    ],
    signal: "order-pattern",
  },
  rollbackMigration: {
    detail: "consequents",
    label: "Rollback or migration path",
    patterns: [
      /\b(?:migrat(?:e|es|ed|ion|ing)|rollback|roll back|revert|undo|backfill|backwards?[- ]compatible|backward compatibility|legacy (?:data|records?|field)|existing (?:data|records?|users)|old (?:field|fields|records?|data)|stored records|copy (?:the )?data|schema (?:change|migration)|data migration)\b/i,
    ],
    signal: "migration-pattern",
  },
  priorityAmongAsks: {
    detail: "consequents",
    label: "Priority among asks",
    patterns: [
      /\b(?:priority|prioriti[sz]e|most important|first priority|optional|mandatory|must[- ]have|nice to have|if time allows|if possible|rank(?:ed)? (?:the )?(?:asks|items|tasks)|primary|secondary)\b/i,
    ],
    signal: "priority-pattern",
  },
  agentConduct: {
    detail: "consequents",
    label: "Agent conduct rule",
    patterns: [
      /\b(?:ask (?:before|me|the user|first)|stop and ask|confirm (?:before|with|first)|check with (?:the )?(?:user|owner)|report (?:uncertainty|back|any)|if unsure|when unsure|do not guess|don't guess|ask if|wait for (?:approval|confirmation)|get approval)\b/i,
    ],
    signal: "conduct-pattern",
  },

  namedTest: {
    detail: "successCriterions",
    label: "Named test or check",
    patterns: [
      /\b(?:npm|yarn|pnpm|bun|npx|cargo|go|pytest|jest|vitest|mocha|node|python|make|bash)\s+(?:run\s+)?(?:[\w:.-]+\s+)?(?:test|tests|typecheck|lint|build|check)\b/i,
      /\b(?:npm|yarn|pnpm|bun)\b[^.\n]{0,60}\b(?:test|typecheck|lint)\b/i,
      /\b(?:unit|integration|e2e|component|automated)\s+tests?\b/i,
      /\b(?:a|an|the|one|write|add)\s+(?:empty\s+)?tests?\b/i,
      /\btests?\s+(?:for|that|covering|covers?|pass|passes|must pass)\b/i,
    ],
    signal: "test-pattern",
  },
  outcomeStatement: {
    detail: "successCriterions",
    label: "Outcome statement",
    patterns: [
      /\b(?:so that|such that|must|should|shall|expect(?:ed|s)?|acceptance|ensure(?:s|d)?|make sure|guarantee(?:s|d)?|success criteria|definition of done|end state|final state|results? in|pass(?:es|ing)?)\b/i,
      /\b(?:so|then)\b[^.;\n]{0,80}\b(?:becomes?|opens?|reopens?|leaves?|removes?|consumes?|rewrites?|records?|restores?|stays?|keeps?|stops?|changes? nothing|appears?|disappears?|hides?|shows?|displays?|aborts?|retries?|fails?|passes?)\b/i,
      /\bwith\b[^.;\n]{0,70}\b(?:restored|prefilled|removed|kept|hidden|shown|updated|reopened|recorded|preserved|unchanged|omitted|included|empty|complete|disabled|enabled)\b/i,
      /\b(?:that|which)\s+(?:lists|resumes?|restores?|reopens?|removes?|records?|rewrites?|leaves?|becomes?|consumes?|keeps?|stays?|stops?|hides?|shows?|displays?|returns?|aborts?|retries?|starts?|appears?|disappears?)\b/i,
      /\b(?:the|a|an|its|their|this|that|each|every|stored|answers?|questions?|deep prompt|session|quick lane|panel|drop-down|catalog|record|task|review|rewrite|validation|data|examples?|pronouns?|findings?|form|field|error|message|button|results?|tests?)\b[^.;\n]{0,70}\b(?:reopens?|removes?|becomes?|leaves?|consumes?|rewrites?|records?|restores?|stays?|keeps?|stops?|changes? nothing|starts? with|appears?|disappears?|shows?|displays?|returns?|aborts?|retries?|passes?|works?|loads?)\b/i,
    ],
    signal: "outcome-pattern",
  },
  conditionalProof: {
    detail: "successCriterions",
    label: "Conditional behaviour with result",
    patterns: [
      /\b(?:if|when|whenever|unless|until|after|before|once|on (?:success|failure|save|error|submit|load)|upon)\b[^.;\n]{0,100}[,;:]?\s*(?:then\s+)?(?:show|shows|keep|keeps|remove|removes|abort|aborts|retry|retries|block|blocks|allow|allows|return|returns|omit|omits|stop|stops|start|starts|stay|stays|display|displays|hide|hides|flag|flags|cut|cuts|pass|passes|fail|fails|reopen|reopens|leave|leaves|change nothing|changes nothing|nothing)\b/i,
      /\b(?:show|shows|display|displays|keep|keeps|appear|appears|send|sends|run|runs|start|starts|stop|stops|flag|flags|cut|cuts)\b[^.;\n]{0,80}\b(?:only (?:after|when|while|if|once)|not while|never while)\b/i,
      /\b(?:zero or one|single character|two characters?|at least \w+ characters?|invalid|empty|missing|failed|failure|old field)\b[^.;\n]{0,100}\b(?:show|shows|keep|keeps|block|blocks|send|sends|abort|aborts|retry|retries|load|loads|stay|stays|start|starts|reopen|reopens|remove|removes|leave|leaves|change nothing|changes nothing)\b/i,
      /\b(?:flagged|shown|hidden|removed|blocked|kept|retried|aborted|skipped|ignored|included|excluded|filtered|allowed|rejected|cut|listed|reopened|left)\b[^.;\n]{0,40}\b(?:without|when|if|unless|until|after|before)\b/i,
    ],
    signal: "conditional-pattern",
  },
};

/** Build the detector registry in canonical rubric leaf order. */
const DETECTORS = ALL_LEAVES.map((leaf) => {
  const spec = Object.values(D).find((s) => s.detail === leaf.detail && s.label === leaf.label);
  if (!spec) throw new Error(`missing detector for ${leaf.detail}::${leaf.label}`);
  return { ...spec, conditional: leaf.conditional, key: `${leaf.detail}::${leaf.label}` };
});

function detectSpec(text, spec) {
  if (spec.label === "Surface") {
    const refs = findPathRefs(text);
    if (refs.length) return { signal: "path-ref", matched: refs[0].text, start: refs[0].start, end: refs[0].end };
    const ids = findIdentifiers(text);
    if (ids.length) return { signal: "identifier", matched: ids[0].text, start: ids[0].start, end: ids[0].end };
  }
  return matchFirst(text, spec.patterns, spec.signal);
}

/** Deterministic leaf pass over free text. Returns canonical labels, evidence and lexicon matches. */
export function detectLeaves(rawText) {
  const text = String(rawText ?? "");
  const labels = emptyLabels();
  const evidence = [];
  for (const spec of DETECTORS) {
    const hit = detectSpec(text, spec);
    if (!hit) continue;
    labels[spec.detail].push(spec.label);
    evidence.push({
      detail: spec.detail,
      label: spec.label,
      key: spec.key,
      signal: hit.signal,
      matched: hit.matched,
      span: { start: hit.start, end: hit.end },
    });
  }

  // The lexicon's absence signal is positive evidence for the shadowed leaf.
  const matches = lexiconMatches(text);
  for (const m of matches) {
    if (!m.absentWhenMatched || !m.detail || !m.leaf) continue;
    if (labels[m.detail].includes(m.leaf)) continue;
    labels[m.detail].push(m.leaf);
    evidence.push({
      detail: m.detail,
      label: m.leaf,
      key: `${m.detail}::${m.leaf}`,
      signal: "lexicon-absentWhen",
      matched: m.range.text,
      span: { start: m.range.start, end: m.range.end },
      phrase: m.entry.phrase,
      shadows: m.shadows,
    });
  }

  return { labels, evidence, lexiconMatches: matches };
}

export { DETECTORS, D };

