// DeepFeedbackChannel (#33 area): the OUT-OF-BAND lane of the pathology scaffold.
// The deep review, the choice of a sample answer from the options list, and the coherent
// integration of that answer into the draft are produced by the experiment orchestrator, NOT
// at measurement time. The measurement therefore observes only the quick grader's reaction to
// an improved draft. This module (a) captures the real deep lane output once per case, so the
// orchestrator authors fixtures against actual questions and option lists, and (b) serves the
// authored fixtures during the measurement cycle.
// Reuse: capture() is the same deepFeedback() invocation the extension makes (see
// scripts/eval-five-axis.ts runDeep); the quick lane is never touched here.

import { execFileSync } from "node:child_process";
import * as path from "node:path";
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  createClaudeProvider, deepFeedback, findPromptFileRefs, SCHEMA_VERSION,
  type ContextSource, type Event, type EventInput, type ModelRequest, type Repository,
} from "../../core/src/index";
import { redact } from "../../extension/src/privacy";
import { buildPromptFilesResult, resolvePromptFileRefs } from "../../extension/src/promptFiles";
import { createInstructionLoader } from "../../extension/src/instructionFiles";

const REPO = process.cwd();
export const DESIGN_FILES = ["ARCHITECTURE.md", "USAGE.md", "CONTEXT.md"];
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

export interface DeepCapture {
  id: string;
  questions: Array<{ question: string; options: string[] }>;
  issues: Array<{ quote: string | null; problem: string }>;
  assumptions: string[];
  contextGaps: string[];
  ready: boolean | null;
  promptVersion: string | null;
  manifestSources: string[];
  latencyMs?: number;
  costUsd?: number;
  error?: string;
}

/** One real deep-lane call against the given draft, production-like settings. */
export async function captureDeep(draft: string, id: string, notes: string): Promise<DeepCapture> {
  const provider = createClaudeProvider({ provider: "claude", model: "haiku", thinkingEffort: "medium" }, { claudePath: "claude" });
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
      provider, model: "haiku", clock: { now: () => Date.now() }, ids: () => `${id}-${++n}`,
      reviews: new MemoryRepo(), questions: new MemoryRepo(),
      sources: (d) => [fileNamesSource(notes), promptFilesSource(d)],
      redact: (t) => redact(t),
      instructions: loader,
      instructionConfig: { instructionFileNames: ["AGENTS.md", "CLAUDE.md"], designFileNames: DESIGN_FILES, shareCode: true },
    },
  );
  if (!res.ok) return { id, questions: [], issues: [], assumptions: [], contextGaps: [], ready: null, promptVersion: null, manifestSources: [], error: res.error.code };
  const r = res.review;
  return {
    id,
    questions: r.questions.map((q) => ({ question: q.question, options: q.options.map((o) => o ?? "").filter(Boolean) })),
    issues: r.issues.map((i) => ({ quote: i.quote ?? null, problem: i.problem })),
    assumptions: r.assumptions,
    contextGaps: r.contextGaps,
    ready: r.ready ?? null,
    promptVersion: r.promptVersion,
    manifestSources: r.contextManifest.sources.map((s) => `${s.source}${s.included ? "" : `(omitted:${s.omittedReason ?? "?"})`}`),
    latencyMs: r.latency,
    costUsd: r.usage.costUsd,
  };
}

export interface TrajectoryFixture {
  id: string;
  initialDraft: string;
  /** Reused validated truth from scripts/five-axis-truth.json (asserted equal by the orchestrator). */
  initialTruth: Record<string, number>;
  convergence: { mode: "exact"; caseId: string; truth: Record<string, number>; note: string };
  /** Orchestrator predictions, qualitative expectations - NOT ground truth. */
  expected: Array<{ iteration: number; expect: Record<string, number>; note: string }>;
  iterations: Array<{
    index: number;
    question: { source: "deep-lane" | "orchestrator"; text: string; options: string[]; chosenIndex: number; chosenAnswer: string; whyChosen: string };
    integration: { rationale: string; targetedAxes: string[]; integratedDraft: string; waivedAxes?: Array<{ axis: string; to: number; reason: string }> };
  }>;
}

export interface Fixtures {
  meta: Record<string, unknown>;
  trajectories: TrajectoryFixture[];
}

export async function loadFixtures(file: string): Promise<Fixtures> {
  return JSON.parse(await readFile(file, "utf8")) as Fixtures;
}

/** git-free project notes: the worktree's git link may be pruned. */
export function projectNotesSafe(): string {
  try {
    const top = execFileSync("git", ["ls-files"], { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n").filter(Boolean).map((f) => f.split("/")[0]);
    const status = execFileSync("git", ["status", "--porcelain"], { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n").map((l) => l.slice(3).trim()).filter(Boolean);
    const lines = [`Top-level entries: ${[...new Set(top)].slice(0, 30).join(", ") || "none"}`];
    if (status.length) lines.push(`Recently changed files: ${[...new Set(status)].join(", ")}`);
    return lines.join("\n");
  } catch {
    return "Top-level entries: core, extension, docs, scripts (static fallback: git unavailable in this worktree)";
  }
}

export async function writeCapture(outDir: string, captures: DeepCapture[]): Promise<void> {
  await writeFile(path.join(outDir, "deep-capture.json"), JSON.stringify(captures, null, 2) + "\n");
}

export type { ModelRequest };
