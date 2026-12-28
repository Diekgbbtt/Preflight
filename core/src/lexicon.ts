// The ambiguous-noun lexicon for the rule-tier notes (cascade ticket 06).
// Collected in docs/research/cascade-attribute-collection.md; the reading rule
// is match plus absence (plan decision D27): an entry yields a note only when
// the attribute it shadows is absent, judged with the signals the rule tier
// already has (path and identifier matches, a nearby number, a to-phrase and
// outcome words). Every entry carries its own absence signal.
import type { Category } from "./types";

/** Shared absence signals: what the change does, where it lands, and a measurable bound. */
const CHANGE_ABSENT = /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i;
const SURFACE_ABSENT = /[\w/-]+\.[a-z]|\b(?:src|lib|components?|pages?|api|server|client|views?|screens?|module|service)\b/i;

export interface LexiconEntry {
  /** The canonical phrase; matching is word-bounded and case-insensitive. */
  phrase: string;
  /** Spelling variants that match the same way. */
  variants?: ReadonlyArray<string>;
  /** "<family>: <attribute>" naming what the entry shadows. */
  shadows: string;
  /** The absence signal: the note fires only when this regex finds nothing. */
  absentWhen: RegExp;
  /** True when the phrase is two or three contiguous words. */
  chunk?: boolean;
}

export interface ShadowNote {
  rule: "ambiguous-noun";
  category: Category;
  severity: "warning";
  message: string;
}

/** What the note asks for, per shadow family. */
const FAMILY_NOTES: Record<string, { category: Category; ask: string }> = {
  "systemContext: affected area": { category: "clarity", ask: "name the area, page or component the change touches" },
  "systemContext: source of truth": { category: "clarity", ask: "name the ticket, document or benchmark that settles the requirement" },
  "systemContext: workflow position": { category: "clarity", ask: "state the trigger or the step this task follows" },
  "systemContext: platform or environment fact": { category: "clarity", ask: "name the runtime, framework or device this assumes" },
  "systemContext: scale or load fact": { category: "clarity", ask: "state the volume, frequency or size with a number" },
  "taskContext: current behaviour or existing parts": { category: "clarity", ask: "state what the affected parts do today" },
  "taskContext: contextual invariant": { category: "scope", ask: "pin the existing behaviour, flow or record that must keep working" },
  "taskContext: observed problem evidence": { category: "clarity", ask: "add the trace, error or steps that show the problem" },
  "taskContext: stated assumption": { category: "clarity", ask: "state the condition you are taking as true" },
  "taskContext: negative requirement or non-goal": { category: "scope", ask: "name what the change must not do" },
  "functional: capability": { category: "action", ask: "say what the change lets the user or the system do" },
  "functional: beneficiary or applicability": { category: "action", ask: "say who benefits or when the behaviour applies" },
  "functional: input-output contract": { category: "action", ask: "state what goes in, what comes out and what must hold" },
  "functional: worked example": { category: "action", ask: "show one sample input with its expected result" },
  "functional: precedence or tie-break rule": { category: "action", ask: "state which rule applies when two could" },
  "functional: failure or exception behaviour": { category: "action", ask: "state what happens on invalid input or failure" },
  "nonFunctional: performance limit": { category: "clarity", ask: "bound the latency or speed with a number" },
  "nonFunctional: security, privacy or safety obligation": { category: "risk", ask: "name the threat and the protection the change must provide" },
  "nonFunctional: accessibility obligation": { category: "clarity", ask: "name the users, devices or checks that satisfy it" },
  "nonFunctional: usability or output-limit obligation": { category: "clarity", ask: "bound the wording, length or format with a rule" },
  "nonFunctional: compatibility or portability obligation": { category: "scope", ask: "name the platforms or versions it must work on" },
  "nonFunctional: consistency or determinism obligation": { category: "clarity", ask: "state which runs must agree on what" },
  "nonFunctional: scalability or capacity obligation": { category: "scope", ask: "state the limit the change must reach" },
  "nonFunctional: resource or cost limit": { category: "scope", ask: "bound the tokens, calls or money it may consume" },
  "nonFunctional: monitoring or observability obligation": { category: "clarity", ask: "name the events, fields and destination" },
  "target: surface": { category: "target", ask: "name the file, page or component where the change lands" },
  "target: what changes there": { category: "target", ask: "state what changes on that surface" },
  "target: integration point or new-code bound": { category: "target", ask: "name the integration point or the new-code bound" },
  "target: enumerated places": { category: "target", ask: "name each place that changes" },
  "target: disambiguated reference": { category: "target", ask: "separate the intended target from the near neighbour" },
  "consequents: named cross-component consequence": { category: "scope", ask: "name the upstream or downstream component and the effect" },
  "consequents: decision settled or delegated": { category: "scope", ask: "close the choice or hand it to the agent explicitly" },
  "consequents: work order": { category: "scope", ask: "state the order of work" },
  "consequents: rollback or migration path": { category: "scope", ask: "state how existing data or users move, or how to undo" },
  "consequents: priority among asks": { category: "scope", ask: "rank the asks or mark the optional one" },
  "consequents: agent conduct rule": { category: "scope", ask: "state when the agent must ask, stop or report uncertainty" },
};

export const AMBIGUOUS_NOUNS: ReadonlyArray<LexiconEntry> = [
  // Group 1: pointers and whole-system targets.
  { phrase: "it", variants: ["this", "that", "them", "these", "those"], shadows: "target: surface", absentWhen: /[\w/-]+\.[a-z]|\b(?:src|lib|app|components?|pages?|api|server|client|views?)\b/i },
  { phrase: "stuff", variants: ["things"], shadows: "functional: capability", absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow)\b/i },
  { phrase: "the thing", shadows: "functional: capability", chunk: true, absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow)\b/i },
  { phrase: "the app", variants: ["the application", "the website", "the site", "the project"], shadows: "systemContext: affected area", chunk: true, absentWhen: /[\w/-]+\.[a-z]|\b(?:src|lib|components?|pages?|api|server|client|views?|screens?|module|service)\b/i },
  { phrase: "the system", variants: ["the frontend", "the backend"], shadows: "systemContext: affected area", chunk: true, absentWhen: /[\w/-]+\.[a-z]|\b(?:src|lib|components?|pages?|api|server|client|views?|screens?|module|service)\b/i },
  { phrase: "the codebase", variants: ["the repo", "the repository"], shadows: "systemContext: affected area", chunk: true, absentWhen: SURFACE_ABSENT },
  { phrase: "the code", shadows: "target: surface", chunk: true, absentWhen: /[\w/-]+\.[a-z]|\b(?:src|lib|components?|pages?|api|server|client|module|service|function|method|class)\b/i },
  { phrase: "all", variants: ["every", "everywhere", "everything"], shadows: "target: enumerated places", absentWhen: /\b(?:each|both|list of|named|following|these)\b/i },
  { phrase: "the whole", variants: ["the entire"], shadows: "target: enumerated places", chunk: true, absentWhen: /\b(?:each|both|list of|named|following|these)\b/i },
  // Group 2: unspecified change or capability.
  { phrase: "change", variants: ["update", "modification", "adjustment"], shadows: "target: what changes there", absentWhen: /\b(?:add|create|rename|move|remove|delete|replace|extend|fix|from .+ to )\b/i },
  { phrase: "refactoring", variants: ["tweak", "cleanup", "optimization"], shadows: "target: what changes there", absentWhen: /\b(?:add|create|rename|move|remove|delete|replace|extend|inline|extract)\b/i },
  { phrase: "fix", variants: ["improvement", "enhancement"], shadows: "functional: capability", absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i },
  { phrase: "functionality", variants: ["support"], shadows: "functional: capability", absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i },
  { phrase: "the data", variants: ["the state", "the output"], shadows: "functional: input-output contract", chunk: true, absentWhen: /\b(?:returns?|yields?|outputs?|sends?|receives?|contains?|carries?|format|field|column|row|json|csv|xml)\b/i },
  { phrase: "some", variants: ["several", "various", "multiple", "more"], shadows: "functional: input-output contract", absentWhen: /\d\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/i },
  { phrase: "the user", variants: ["the users"], shadows: "functional: beneficiary or applicability", chunk: true, absentWhen: /\b(?:when|whenever|during|after|before|admin|customer|visitor|member|owner|guest|editor|reviewer|operator)\b/i },
  { phrase: "make it work", shadows: "functional: input-output contract", chunk: true, absentWhen: /\b(?:returns?|yields?|outputs?|shows?|displays?|passes?|succeeds?)\b/i },
  { phrase: "make it better", variants: ["make it faster", "make it nicer", "make it simpler"], shadows: "functional: capability", chunk: true, absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i },
  { phrase: "clean up", variants: ["tidy up"], shadows: "target: what changes there", chunk: true, absentWhen: /\b(?:add|create|rename|move|remove|delete|replace|extend|inline|extract|deduplicate)\b/i },
  { phrase: "deal with", variants: ["sort out", "look into", "look at"], shadows: "functional: capability", chunk: true, absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i },
  { phrase: "work on", variants: ["help me with", "help with"], shadows: "functional: capability", chunk: true, absentWhen: /\b(?:add|create|update|delete|remove|rename|move|send|fetch|store|show|hide|block|allow|return|prevent|limit)\b/i },
  { phrase: "behaviour", variants: ["behavior", "logic"], shadows: "functional: input-output contract", absentWhen: /\b(?:returns?|yields?|outputs?|shows?|displays?|passes?|succeeds?|receives?|throws?|rejects?)\b/i },
  { phrase: "validation", shadows: "functional: input-output contract", absentWhen: /\b(?:invalid|valid|empty|missing|required|must|rejects?|accepts?|error)\b/i },
  { phrase: "handling", shadows: "functional: failure or exception behaviour", absentWhen: /\b(?:fail|fails|error|invalid|missing|empty|timeout|retry|throw|throws|crash|catch)\b/i },
  { phrase: "edge cases", shadows: "functional: failure or exception behaviour", chunk: true, absentWhen: /\b(?:fail|fails|error|invalid|missing|empty|timeout|retry|throw|throws|crash|catch|when|if)\b/i },
  { phrase: "and so on", variants: ["etc"], shadows: "functional: failure or exception behaviour", chunk: true, absentWhen: /\b(?:fail|fails|error|invalid|missing|empty|timeout|retry|throw|throws|crash|catch|list|named)\b/i },
  { phrase: "as needed", variants: ["in some cases"], shadows: "functional: beneficiary or applicability", chunk: true, absentWhen: /\b(?:when|whenever|during|after|before|if|unless|until)\b/i },
  { phrase: "when appropriate", shadows: "functional: precedence or tie-break rule", chunk: true, absentWhen: /\b(?:first|instead|rather than|prefer|fallback|otherwise|tie|if)\b/i },
  { phrase: "or something", variants: ["something like"], shadows: "functional: worked example", chunk: true, absentWhen: /\b(?:e\.g\.|for example|such as|i\.e\.|sample|like this)\b/i },
  // Group 3: defects without evidence.
  { phrase: "bug", variants: ["error", "exception", "issue", "problem", "crash"], shadows: "taskContext: observed problem evidence", absentWhen: /\b(?:trace|stack|log|message|screenshot|repro|steps|reproduce|line \d+)\b/i },
  // Group 4: unmeasured quality.
  { phrase: "performance", variants: ["speed"], shadows: "nonFunctional: performance limit", absentWhen: /\d|\b(?:ms|seconds?|minutes?|percent|%|faster than|slower than|under|within)\b/i },
  { phrase: "security", shadows: "nonFunctional: security, privacy or safety obligation", absentWhen: /\b(?:auth|password|token|secret|encrypt|inject|sanitize|permission|role|threat)\b/i },
  { phrase: "accessibility", shadows: "nonFunctional: accessibility obligation", absentWhen: /\b(?:keyboard|screen reader|contrast|focus|aria|alt text|tab)\b/i },
  { phrase: "quality", shadows: "nonFunctional: usability or output-limit obligation", absentWhen: /\b(?:length|words|characters|format|language|concise|limit|bound)\b/i },
  { phrase: "user experience", variants: ["UX"], shadows: "nonFunctional: usability or output-limit obligation", chunk: true, absentWhen: /\b(?:length|words|characters|format|language|concise|limit|bound|flow|screen)\b/i },
  { phrase: "scalability", shadows: "nonFunctional: scalability or capacity obligation", absentWhen: /\d|\b(?:users|rows|requests|per second|concurrent|growth|limit)\b/i },
  { phrase: "efficiency", shadows: "nonFunctional: resource or cost limit", absentWhen: /\d|\b(?:tokens?|calls?|memory|bytes|budget|cost|cache)\b/i },
  { phrase: "consistency", shadows: "nonFunctional: consistency or determinism obligation", absentWhen: /\b(?:same input|same order|deterministic|stable|across runs|idempotent)\b/i },
  { phrase: "reliability", shadows: "functional: failure or exception behaviour", absentWhen: /\b(?:fail|fails|error|invalid|missing|empty|timeout|retry|throw|throws|crash|catch|rate|uptime)\b/i },
  { phrase: "logging", variants: ["monitoring"], shadows: "nonFunctional: monitoring or observability obligation", absentWhen: /\b(?:events?|fields?|destination|metrics?|traces?|alerts?|level)\b/i },
  { phrase: "works everywhere", shadows: "nonFunctional: compatibility or portability obligation", chunk: true, absentWhen: /\b(?:browser|node|windows|macos|linux|ios|android|version|device|platform)\b/i },
  // Group 5: open choices and presumptions.
  { phrase: "as usual", shadows: "systemContext: workflow position", chunk: true, absentWhen: /\b(?:after|before|when|while|during|every|each|trigger|step)\b/i },
  { phrase: "the docs", variants: ["the spec", "the documentation"], shadows: "systemContext: source of truth", chunk: true, absentWhen: /\b(?:ticket|document|specification|design|benchmark|readme|issue|link)\b/i },
  { phrase: "without breaking anything", variants: ["do not break anything"], shadows: "taskContext: contextual invariant", chunk: true, absentWhen: /\b(?:unchanged|keeps?|keep|stays?|must (?:keep|continue)|still|pin)\b/i },
  { phrase: "the rest", variants: ["everything else"], shadows: "taskContext: negative requirement or non-goal", chunk: true, absentWhen: /\b(?:not|never|excluding|out of scope|except|must not)\b/i },
  { phrase: "the existing code", variants: ["the current implementation"], shadows: "taskContext: current behaviour or existing parts", chunk: true, absentWhen: /\b(?:currently|today|already|does|does not|returns?|shows?|behaves?)\b/i },
  { phrase: "obviously", shadows: "taskContext: stated assumption", absentWhen: /\b(?:assum|given that|suppose|because)\b/i },
  { phrase: "best practices", variants: ["the usual way", "the standard way"], shadows: "consequents: decision settled or delegated", chunk: true, absentWhen: /\b(?:convention|standard|style guide|pattern|naming|instead of|decide|choose)\b/i },
  { phrase: "use your judgement", variants: ["use your judgment"], shadows: "consequents: decision settled or delegated", chunk: true, absentWhen: /\b(?:convention|standard|style guide|pattern|instead of|decide|choose|option|prefer)\b/i },
  { phrase: "be careful", shadows: "consequents: agent conduct rule", chunk: true, absentWhen: /\b(?:ask|stop|confirm|report|uncertain|verify|check first)\b/i },
  { phrase: "the environment", variants: ["the setup", "the stack"], shadows: "systemContext: platform or environment fact", chunk: true, absentWhen: /\b(?:node|browser|windows|macos|linux|ios|android|version|runtime|framework)\b/i },
  { phrase: "a lot of", variants: ["lots of"], shadows: "systemContext: scale or load fact", chunk: true, absentWhen: /\d|\b(?:thousands?|millions?|per second|per day|daily|hourly)\b/i },
  { phrase: "where needed", variants: ["where relevant"], shadows: "target: enumerated places", chunk: true, absentWhen: /\b(?:each|both|list of|named|following|these|in)\b/i },
  { phrase: "if possible", shadows: "consequents: priority among asks", chunk: true, absentWhen: /\b(?:priority|first|most important|optional|must-have|rank)\b/i },
  { phrase: "at some point", shadows: "consequents: work order", chunk: true, absentWhen: /\b(?:first|then|after|before|step|order|measure|start with)\b/i },
  { phrase: "migration", shadows: "consequents: rollback or migration path", absentWhen: /\b(?:migrate|rollback|undo|revert|backwards? compatible|copy|move|schema)\b/i },
  { phrase: "integration", shadows: "target: integration point or new-code bound", absentWhen: /\b(?:wire|hook into|wired into|new file|extend|attach|connect|endpoint)\b/i },
  { phrase: "without side effects", shadows: "consequents: named cross-component consequence", chunk: true, absentWhen: /[\w/-]+\.[a-z]|\b(?:upstream|downstream|component|module|service|api|table|affects?|updates?|writes?)\b/i },
  { phrase: "the old one", variants: ["the other one"], shadows: "target: disambiguated reference", chunk: true, absentWhen: /\b(?:not the|instead of|rather than|named|the one in|the one at)\b/i },
];

/** The note a matched entry earns when the attribute it shadows is absent. */
export function shadowNote(shadows: string, match: string): ShadowNote | null {
  const family = FAMILY_NOTES[shadows];
  if (!family) return null;
  return {
    rule: "ambiguous-noun",
    category: family.category,
    severity: "warning",
    message: `"${match}" is ambiguous here. ${family.ask}.`,
  };
}
