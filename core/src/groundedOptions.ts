// Grounded options for lookup questions (#16, decided in docs/decisions/grounded-question-options.md).
// Pure: the caller supplies the workspace file names and the files that define a term.
// Copied from the #63 evaluation script, which stays the record of the evaluation.

/** At most this many grounded options, the same limit as model options (MAX_OPTIONS). */
const MAX_GROUNDED = 3;

/** "Where is X" / "which file …": a question about where existing code is, not where it should go. */
export function isLookupQuestion(question: string): boolean {
  const q = question.toLowerCase();
  if (/^where should\b/.test(q)) return false; // a design decision, not a lookup
  if (/\b(appear|appears|shown|show|see)\b/.test(q)) return false; // where the user sees something, not where code is
  if (/\band\b/.test(q)) return false; // compound: grounded options would drop the second part
  if (/\bsupposed to\b|\bwhere (is|are) (the |a |an )?new\b/.test(q)) return false; // where something new should go: a design decision
  // "where does … live" was added after the #16 live check, which missed "Where does assemble live?".
  return /\bwhere (is|are)\b|\bwhich (file|files|part of the code|function|module)\b|\bwhich \w+ file\b|\bwhere\b[^?]*\b(stored|belong)\b|\bwhere (does|do)\b[^?]*\blives?\b/.test(q);
}

/** Identifiers in a text: backticked words, camelCase, PascalCase with an inner capital, snake_case. */
function identifiers(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(/`([^`\s]+)`/g)) found.add(m[1]);
  for (const m of text.matchAll(/\b[A-Za-z_][A-Za-z0-9_]*\b/g)) {
    const w = m[0];
    if (/[a-z][A-Z]/.test(w) || /[a-z0-9]_[a-z0-9]/i.test(w)) found.add(w);
  }
  return [...found];
}

const STOP = new Set(
  "which what where is are the a an should does do file files part code function functions module of in to new lines line go goes receive belong belongs stored look looks like and it that this runs run live lives".split(" "),
);

/** Search terms: identifiers first, then the remaining content words of the question. */
export function lookupTerms(question: string): string[] {
  const words = question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP.has(w));
  return [...new Set([...identifiers(question), ...words])];
}

const SKIP = /(^|\/)(node_modules|dist)\//;
const stem = (p: string) => p.slice(p.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "").toLowerCase();

/**
 * Up to 3 candidate paths: files that define a term, then files whose name is the term,
 * then files whose name contains it. Only paths leave this function, never file content.
 */
export function rankCandidates(terms: string[], files: string[], definitions: Map<string, string[]>): string[] {
  const out: string[] = [];
  const add = (p: string) => {
    if (!out.includes(p) && !SKIP.test(p)) out.push(p);
  };
  for (const t of terms) for (const p of definitions.get(t) ?? []) add(p);
  // Source before tests before everything else, then shorter paths first.
  const kind = (f: string) => (/(^|\/)src\//.test(f) ? 0 : /(^|\/)test\//.test(f) ? 1 : 2);
  const usable = files.filter((f) => !SKIP.test(f)).sort((a, b) => kind(a) - kind(b) || a.length - b.length || (a < b ? -1 : 1));
  for (const t of terms) for (const f of usable) if (stem(f) === t.toLowerCase()) add(f);
  for (const t of terms) for (const f of usable) if (stem(f).includes(t.toLowerCase())) add(f);
  return out.slice(0, MAX_GROUNDED);
}

/** Where grounded options come from: workspace file names and the files that define each term. */
export interface GroundingSource {
  lookup(terms: string[]): Promise<{ files: string[]; definitions: Map<string, string[]> }>;
}

/**
 * Real candidate paths for a lookup question, or [] when the question is not a lookup,
 * nothing matches or the lookup fails. A failure never stops the review.
 */
export async function groundOptions(question: string, source: GroundingSource): Promise<string[]> {
  if (!isLookupQuestion(question)) return [];
  const terms = lookupTerms(question);
  try {
    const found = await source.lookup(terms);
    return rankCandidates(terms, found.files, found.definitions);
  } catch {
    return [];
  }
}
