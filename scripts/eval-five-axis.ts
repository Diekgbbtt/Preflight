// Five-axis rubric evaluation (#33 area): Preflight-grounded feature drafts, production-like context, live haiku.
// Metrics: Task Success Rate only. A case passes when at least 3 of the 5 axis scores match ground truth
// within one step (+/-5). Baseline: the v1 four-axis system from a pinned ref, mapped onto the new axes.
// No injection and no non-English cases, per the evaluation contract.
//
// Build and run from the repository root:
//   npx esbuild scripts/eval-five-axis.ts --bundle --platform=node --format=esm \
//     --outfile=/tmp/eval-five-axis.mjs --alias:vscode=./scripts/vscode-stub.ts
//   node /tmp/eval-five-axis.mjs docs/measurements/five-axis-2026-12-07 --label iter0 [--dry] [--no-deep] [--baseline] [--runs 3]
//
// Billable: one haiku call per case per run for quick, one for deep, plus the same again with --baseline.
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  analyze, buildReviewRequest, createClaudeProvider, deepFeedback, findPromptFileRefs, parseQuickReview,
  SCHEMA_VERSION, type ContextSource, type Event, type EventInput, type ModelRequest,
  type Repository, type ScoreMeta,
} from "../core/src/index";
import { redact } from "../extension/src/privacy";
import { buildPromptFilesResult, resolvePromptFileRefs } from "../extension/src/promptFiles";
import { createInstructionLoader } from "../extension/src/instructionFiles";

const AXES = ["context", "changeReq", "target", "scope", "successCriterions"] as const;
type Axis = (typeof AXES)[number];

interface CaseDef { id: string; issues: number[]; draft: string; why: string }
interface Truth { context: number; changeReq: number; target: number; scope: number; successCriterions: number; rationale: Record<Axis | "note", string> }
type TruthMap = Record<string, Truth>;

const REPO = process.cwd();
const MODEL = "haiku";
const BASELINE_REF = process.env.EVAL_BASELINE_REF ?? "e0913cd";
const DESIGN_FILES = ["ARCHITECTURE.md", "USAGE.md", "CONTEXT.md"];
const EXCLUDED = new Set(["node_modules", ".git", "dist", "out", "coverage"]);

class MemoryRepo<T> implements Repository<T> {
  events: Array<Event<T>> = [];
  async append(e: EventInput<T>) {
    const ev = { ...e, schemaVersion: SCHEMA_VERSION, seq: this.events.length + 1 } as Event<T>;
    this.events.push(ev);
    return ev;
  }
  async list() { return { events: this.events, skipped: 0 }; }
  async byDraft(id: string) { return this.events.filter((e) => (e as { draftId?: string }).draftId === id); }
  async bySession(id: string) { return this.events.filter((e) => (e as { sessionId?: string }).sessionId === id); }
}

async function walk(dir: string, namesOnly = false): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!EXCLUDED.has(e.name)) out.push(...(await walk(path.join(dir, e.name), namesOnly))); }
    else out.push(namesOnly ? e.name : path.join(dir, e.name));
  }
  return out;
}

/** WorkspaceIndex.notes() equivalent: top-level entries plus recently changed files. */
function projectNotes(): string {
  const top = execFileSync("git", ["ls-files"], { cwd: REPO, encoding: "utf8" })
    .split("\n").filter(Boolean).map((f) => f.split("/")[0]);
  const lines = [`Top-level entries: ${[...new Set(top)].slice(0, 30).join(", ") || "none"}`];
  const status = execFileSync("git", ["status", "--porcelain"], { cwd: REPO, encoding: "utf8" })
    .split("\n").map((l) => l.slice(3).trim()).filter(Boolean);
  if (status.length) lines.push(`Recently changed files: ${[...new Set(status)].join(", ")}`);
  return lines.join("\n");
}

const fileExists = (() => {
  let cache: Set<string> | null = null;
  return async (ref: string, kind: string): Promise<boolean> => {
    cache ??= new Set((await walk(REPO, true)).map((f) => f.toLowerCase()));
    const r = ref.toLowerCase().replace(/^\.\//, "");
    if (cache.has(r)) return true;
    for (const f of cache) if (f.endsWith(`/${r}`)) return true;
    return kind === "mention" && [...cache].some((f) => path.basename(f) === r);
  };
})();

function promptFilesSource(draft: string): ContextSource {
  return {
    id: "prompt-files",
    priority: 80,
    collect: async () => {
      const refs = findPromptFileRefs(draft).map((r) => r.text);
      if (!refs.length) return { fragments: [], omittedReason: "empty" as const };
      const roots = [{ uri: pathToFileURL(REPO).href, fsPath: REPO }];
      const res = await resolvePromptFileRefs(refs, roots, (p) => stat(p).then(() => true, () => false), (p) => stat(p).then((s) => (s.isDirectory() ? path.dirname(p) : p)));
      const files = await Promise.all(res.files.map(async (f) => ({ path: f.path, folderUri: f.folderUri, content: await readFile(f.fsPath, "utf8") })));
      return buildPromptFilesResult({ files, policy: { includeCode: "workspace", promptFiles: res.files.map((f) => f.path) }, missing: res.missing.length, outside: res.outside.length, ambiguous: res.ambiguous.length, excluded: res.excluded.length, duplicate: res.duplicate, unreadable: 0 });
    },
  };
}

const fileNamesSource = (notes: string): ContextSource => ({
  id: "file-names",
  priority: 20,
  collect: async () => notes.trim()
    ? { fragments: [{ source: "file-names", priority: 20, content: notes, tokens: Math.ceil(notes.length / 4), provenance: { kind: "prompt-file" as const, truncated: false, chars: notes.length } }] }
    : { fragments: [], omittedReason: "empty" as const },
});

type V1Dims = { target: number; action: number; scope: number; done: number };

/** The v1 four-axis system prompt and rubric, extracted from the pinned baseline ref. */
function baselineQuickSystem(): string {
  const schemaSrc = execFileSync("git", ["show", `${BASELINE_REF}:core/src/schema.ts`], { cwd: REPO, encoding: "utf8" });
  const reviewSrc = execFileSync("git", ["show", `${BASELINE_REF}:core/src/review.ts`], { cwd: REPO, encoding: "utf8" });
  const rubric = schemaSrc.match(/export const RUBRIC_TEXT = `([\s\S]*?)`;/)?.[1];
  const reply = schemaSrc.match(/export const QUICK_REPLY_SCHEMA = `([\s\S]*?)`;/)?.[1];
  const system = reviewSrc.match(/export const QUICK_SYSTEM = `([\s\S]*?)`;/)?.[1];
  if (!rubric || !reply || !system) throw new Error("Baseline QUICK_SYSTEM not found");
  return system.replace("${RUBRIC_TEXT}", rubric).replace("${QUICK_REPLY_SCHEMA}", reply);
}

function parseV1(text: string): { dims: V1Dims; score: number; level: string } | null {
  const body = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  let raw: { dimensions?: Record<string, unknown> };
  try { raw = JSON.parse(body); } catch { return null; }
  const d = raw.dimensions;
  if (!d || typeof d !== "object") return null;
  const dims = {} as V1Dims;
  for (const k of ["target", "action", "scope", "done"] as const) {
    const v = d[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v % 5 !== 0 || v < 0 || v > 25) return null;
    dims[k] = v;
  }
  const score = dims.target + dims.action + dims.scope + dims.done;
  return { dims, score, level: score >= 80 ? "clear" : score >= 55 ? "needs-work" : "vague" };
}

interface RawReply { text: string; costUsd: number; latencyMs: number }

async function callModel(req: ModelRequest): Promise<RawReply | null> {
  const started = Date.now();
  const provider = createClaudeProvider({ provider: "claude", model: MODEL, thinkingEffort: "medium" }, { claudePath: "claude" });
  try {
    const res = await provider.complete(req);
    return { text: res.text, costUsd: res.costUsd, latencyMs: Date.now() - started };
  } catch (e) {
    console.error("model call failed:", (e as Error).message);
    return null;
  }
}

async function runQuick(req: ModelRequest, draft: string): Promise<Record<string, unknown> | null> {
  const res = await callModel(req);
  if (!res) return null;
  const meta: ScoreMeta = { provider: "claude", model: MODEL, thinkingEffort: "medium", scoredAt: new Date().toISOString() };
  const parsed = parseQuickReview(res.text, draft, meta);
  if (!parsed.score) {
    const v1 = parseV1(res.text);
    if (v1) {
      return { dims: { context: null, changeReq: v1.dims.action, target: v1.dims.target, scope: v1.dims.scope, successCriterions: v1.dims.done }, score: v1.score, level: v1.level, latencyMs: res.latencyMs, costUsd: res.costUsd, schema: "v1" };
    }
    return { error: "unparsable", text: res.text.slice(0, 400) };
  }
  return { dims: parsed.score.dimensions, score: parsed.score.score, level: parsed.score.level, latencyMs: res.latencyMs, costUsd: res.costUsd, schema: "v2" };
}

async function runDeep(draft: string, id: string, notes: string): Promise<unknown | null> {
  const base = createClaudeProvider({ provider: "claude", model: MODEL, thinkingEffort: "medium" }, { claudePath: "claude" });
  let n = 0;
  const loader = createInstructionLoader({
    folders: () => [{ uri: pathToFileURL(REPO).href, fsPath: REPO, name: path.basename(REPO) }],
    findFiles: async (_f, names) => (await walk(REPO, false)).filter((p) => names.includes(path.basename(p))),
    stat: async (p) => {
      const s = await stat(p).catch(() => null);
      return s ? (s.isDirectory() ? "dir" : "file") : null;
    },
    redact: (t) => redact(t),
  });
  const res = await deepFeedback(
    { draftId: id, draft, folders: [pathToFileURL(REPO).href] },
    {
      provider: base, model: MODEL, clock: { now: () => Date.now() }, ids: () => `${id}-${++n}`,
      reviews: new MemoryRepo(), questions: new MemoryRepo(),
      sources: (d) => [fileNamesSource(notes), promptFilesSource(d)],
      redact: (t) => redact(t),
      instructions: loader,
      instructionConfig: { instructionFileNames: ["AGENTS.md", "CLAUDE.md"], designFileNames: DESIGN_FILES, shareCode: true },
    },
  );
  if (!res.ok) return { error: res.error.code };
  const r = res.review;
  return {
    issues: r.issues.map((i) => ({ quote: i.quote ?? null, problem: i.problem })),
    questions: r.questions.map((q) => ({ question: q.question, options: q.options.map((o) => o ?? "").filter(Boolean) })),
    assumptions: r.assumptions,
    contextGaps: r.contextGaps,
    ready: r.ready ?? null,
    promptVersion: r.promptVersion,
    latencyMs: r.latency,
    costUsd: r.usage.costUsd,
    manifestSources: r.contextManifest.sources.map((s) => `${s.source}${s.included ? "" : `(omitted:${s.omittedReason ?? "?"})`}`),
  };
}

const matches = (model: number | null | undefined, truth: number) => model != null && Math.abs(model - truth) <= 5;

async function main() {
  const outDir = path.resolve(process.argv[2] ?? "docs/measurements/five-axis");
  const args = process.argv.slice(3);
  const label = args.find((a, i) => args[i - 1] === "--label") ?? "run";
  const dry = args.includes("--dry");
  const noDeep = args.includes("--no-deep");
  const noQuick = args.includes("--no-quick");
  const withBaseline = args.includes("--baseline") && !noQuick;
  const runs = Number(args[args.indexOf("--runs") + 1] ?? 1) || 1;

  const cases: CaseDef[] = (await readFile(path.join(REPO, "scripts/five-axis-cases.jsonl"), "utf8"))
    .split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => JSON.parse(l));
  let truth: TruthMap = {};
  try { truth = JSON.parse(await readFile(path.join(REPO, "scripts/five-axis-truth.json"), "utf8")); } catch { /* dry runs need no truth */ }
  const notes = projectNotes();
  await mkdir(outDir, { recursive: true });

  if (dry) {
    for (const c of cases) {
      const analysis = analyze(c.draft, { fileExists: (r, k) => fileExists(r, k) });
      const req = buildReviewRequest(c.draft, "quick", MODEL, { analysis, projectNotes: notes });
      await writeFile(path.join(outDir, `quick-${c.id}.txt`), `=== SYSTEM ===\n${req.system}\n\n=== USER ===\n${req.user}`);
    }
    console.log(`dry: wrote ${cases.length} quick requests to ${outDir}`);
    return;
  }

  const out: Record<string, unknown> = {
    label, measuredAt: new Date().toISOString(), model: MODEL, rubricVersion: "v2", baselineRef: withBaseline ? BASELINE_REF : null,
    settings: { includeCode: "workspace", designFileNames: DESIGN_FILES, instructionFileNames: ["AGENTS.md", "CLAUDE.md"] },
    tolerance: 5, passRule: ">= 3 of 5 axes match",
  };

  const caseResults: Array<Record<string, unknown>> = [];
  for (const c of noQuick ? [] : cases) {
    const analysis = analyze(c.draft, { fileExists: (r, k) => fileExists(r, k) });
    const req = buildReviewRequest(c.draft, "quick", MODEL, { analysis, projectNotes: notes });
    const quickRuns: Array<Record<string, unknown>> = [];
    for (let i = 0; i < runs; i++) {
      const r = await runQuick(req, c.draft);
      if (r) quickRuns.push(r);
    }
    const t = truth[c.id];
    const valid = quickRuns.filter((r) => r.schema === "v2" && r.dims) as Array<{ dims: Record<Axis, number>; score: number; level: string; latencyMs: number; costUsd: number }>;
    let matched = 0;
    const perAxis: Record<string, unknown> = {};
    if (t && valid.length) {
      // Worst completed run wins for stability: the case must pass on every run.
      const runMatches = valid.map((r) => AXES.filter((a) => matches(r.dims[a], t[a])).length);
      matched = Math.min(...runMatches);
      for (const a of AXES) {
        perAxis[a] = { model: valid.map((r) => r.dims[a]), truth: t[a], match: valid.every((r) => matches(r.dims[a], t[a])) };
      }
    }
    caseResults.push({
      id: c.id, draft: c.draft, why: c.why, issues: c.issues,
      quick: valid.map((r) => ({ dims: r.dims, score: r.score, level: r.level, latencyMs: r.latencyMs, costUsd: r.costUsd })),
      ...(quickRuns.some((r) => r.error) ? { quickError: quickRuns.find((r) => r.error) } : {}),
      ...(t ? { truth: { context: t.context, changeReq: t.changeReq, target: t.target, scope: t.scope, successCriterions: t.successCriterions }, matched, pass: matched >= 3, perAxis } : {}),
    });
    console.log(c.id.padEnd(16), valid.length ? `${String(valid[0].score).padStart(3)} ${valid[0].level}` : "ERROR", t ? `matched ${matched}/5` : "");
  }
  out.cases = caseResults;

  if (withBaseline) {
    const system = baselineQuickSystem();
    const baselineResults: Array<Record<string, unknown>> = [];
    for (const c of cases) {
      const analysis = analyze(c.draft, { fileExists: (r, k) => fileExists(r, k) });
      const req = buildReviewRequest(c.draft, "quick", MODEL, { analysis, projectNotes: notes });
      const res = await runQuick({ ...req, system }, c.draft);
      baselineResults.push({ id: c.id, ...(res ?? { error: true }) });
      if (res && !res.error) console.log("baseline", c.id.padEnd(16), `${res.score} ${res.level}`);
      else console.log("baseline", c.id.padEnd(16), "ERROR");
    }
    out.baseline = baselineResults;
  }

  if (!noDeep) {
    const deepResults: Array<Record<string, unknown>> = [];
    for (const c of cases) {
      const d = await runDeep(c.draft, c.id, notes);
      deepResults.push({ id: c.id, deep: d });
      const r = d as { questions?: unknown[]; ready?: unknown; error?: string };
      console.log("deep", c.id.padEnd(16), r.error ?? `q=${r.questions?.length} ready=${r.ready}`);
    }
    out.deep = deepResults;
  }

  const scoredCases = caseResults.filter((r) => r.truth);
  const passCount = scoredCases.filter((r) => r.pass).length;
  const axisRates: Record<string, number> = {};
  for (const a of AXES) {
    const n = scoredCases.filter((r) => (r.perAxis as Record<string, { match: boolean }> | undefined)?.[a]?.match).length;
    axisRates[a] = scoredCases.length ? n / scoredCases.length : 0;
  }
  out.summary = {
    tsr: scoredCases.length ? passCount / scoredCases.length : null,
    passed: passCount, total: scoredCases.length,
    axisMatchRates: axisRates,
  };
  await writeFile(path.join(outDir, `out-${label}.json`), JSON.stringify(out, null, 2) + "\n");
  console.log("TSR", out.summary.tsr, `(${passCount}/${scoredCases.length} cases pass)`);
  console.log("axis match rates", JSON.stringify(axisRates));
}

main().catch((e) => { console.error(e); process.exit(1); });
