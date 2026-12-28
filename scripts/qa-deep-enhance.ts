// Local Preflight deep review + enhancement pass for the study-kit starting drafts.
// Uses the package core interfaces (deepFeedback, improvePrompt) with sonnet/medium defaults.
import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createClaudeProvider, deepFeedback, findPromptFileRefs, improvePrompt, SCHEMA_VERSION,
  type ContextSource, type Event, type EventInput, type Repository,
} from "../core/src/index";
import { redact } from "../extension/src/privacy";
import { buildPromptFilesResult, resolvePromptFileRefs } from "../extension/src/promptFiles";

const KIT = process.env.STUDY_KIT ?? "/Users/diekgbbtt/Preflight/.worktrees/preflight-study-kit";
const OUT = process.env.DEEP_OUT ?? path.resolve("docs/measurements/qa-deep-enhance-2026-12-22");
const MODEL = process.env.DEEP_MODEL ?? "sonnet";
const EFFORT = process.env.DEEP_EFFORT ?? "medium";

interface StartDraft { id: string; task: "A" | "B"; omittedRequirement: string; draft: string }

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

function taskRoot(task: "A" | "B"): string {
  return path.join(KIT, "tasks", task === "A" ? "task-a-search" : "task-b-settings");
}

function fileNamesSource(notes: string): ContextSource {
  return {
    id: "file-names", priority: 20,
    collect: async () => notes.trim()
      ? { fragments: [{ source: "file-names", priority: 20, content: notes, tokens: Math.ceil(notes.length / 4), provenance: { kind: "prompt-file" as const, truncated: false, chars: notes.length } }] }
      : { fragments: [], omittedReason: "empty" as const },
  };
}

function promptFilesSource(draft: string, root: string): ContextSource {
  return {
    id: "prompt-files", priority: 80,
    collect: async () => {
      const refs = findPromptFileRefs(draft).map((r) => r.text);
      if (!refs.length) return { fragments: [], omittedReason: "empty" as const };
      const roots = [{ uri: pathToFileURL(root).href, fsPath: root }];
      const res = await resolvePromptFileRefs(refs, roots, (p) => stat(p).then(() => true, () => false), (p) => stat(p).then((s) => (s.isDirectory() ? path.dirname(p) : p)));
      const files = await Promise.all(res.files.map(async (f) => ({ path: f.path, folderUri: f.folderUri, content: await readFile(f.fsPath, "utf8") })));
      return buildPromptFilesResult({ files, policy: { includeCode: "workspace", promptFiles: res.files.map((f) => f.path) }, missing: res.missing.length, outside: res.outside.length, ambiguous: res.ambiguous.length, excluded: res.excluded.length, duplicate: res.duplicate, unreadable: 0 });
    },
  };
}

async function notesFor(task: "A" | "B"): Promise<string> {
  const entries = (await readdir(taskRoot(task))).filter((n) => n !== "node_modules" && n !== "dist").sort();
  return `Top-level entries: ${entries.join(", ")}`;
}

async function runReview(): Promise<void> {
  const starts = JSON.parse(await readFile(path.join(OUT, "starts.json"), "utf8")) as { meta: unknown; drafts: StartDraft[] };
  const provider = createClaudeProvider({ provider: "claude", model: MODEL, thinkingEffort: EFFORT }, { claudePath: "claude" });
  const results: unknown[] = [];
  for (const draft of starts.drafts) {
    const root = taskRoot(draft.task);
    const notes = await notesFor(draft.task);
    let n = 0;
    const res = await deepFeedback(
      { draftId: draft.id, draft: draft.draft, folders: [pathToFileURL(root).href] },
      {
        provider, model: MODEL, clock: { now: () => Date.now() }, ids: () => `${draft.id}-${++n}`,
        reviews: new MemoryRepo(), questions: new MemoryRepo(),
        sources: (d) => [fileNamesSource(notes), promptFilesSource(d, root)],
        redact,
        instructionConfig: { instructionFileNames: [], shareCode: false },
      },
    );
    if (!res.ok) {
      results.push({ id: draft.id, task: draft.task, ok: false, error: res.error });
      console.log(`${draft.id}: deep review failed: ${res.error.code}`);
      continue;
    }
    const r = res.review;
    results.push({
      id: draft.id, task: draft.task, omittedRequirement: draft.omittedRequirement, ok: true,
      model: MODEL, thinkingEffort: EFFORT, reviewId: res.reviewId,
      review: {
        issues: r.issues, questions: r.questions, assumptions: r.assumptions, ready: r.ready,
        usage: r.usage, latency: r.latency, promptVersion: r.promptVersion,
      },
    });
    console.log(`${draft.id}: issues ${r.issues.length}, questions ${r.questions.length}, assumptions ${r.assumptions.length}, ready ${r.ready}, version ${r.promptVersion}`);
    for (const q of r.questions) console.log(`  Q: ${q.question}\n     why: ${q.why}\n     options: ${q.options.join(" | ")}`);
  }
  await writeFile(path.join(OUT, "reviews.json"), JSON.stringify({ meta: { generatedAt: new Date().toISOString(), model: MODEL, thinkingEffort: EFFORT, promptSource: "local core deep-v7" }, results }, null, 2) + "\n");
}

async function runImprove(): Promise<void> {
  const starts = JSON.parse(await readFile(path.join(OUT, "starts.json"), "utf8")) as { meta: unknown; drafts: StartDraft[] };
  const reviews = JSON.parse(await readFile(path.join(OUT, "reviews.json"), "utf8")) as { results: Array<{ id: string; ok: boolean; review?: { issues: unknown[]; questions: Array<{ question: string; why: string; options: string[] }>; assumptions: string[]; ready?: boolean; usage: unknown; latency: number; promptVersion: string } }> };
  const answersFile = JSON.parse(await readFile(path.join(OUT, "answers.json"), "utf8")) as { entries: Record<string, Array<{ question: string; answer: string }>> };
  const provider = createClaudeProvider({ provider: "claude", model: MODEL, thinkingEffort: EFFORT }, { claudePath: "claude" });
  const out: unknown[] = [];
  for (const draft of starts.drafts) {
    const reviewEntry = reviews.results.find((r) => r.id === draft.id);
    if (!reviewEntry?.ok || !reviewEntry.review) { out.push({ id: draft.id, ok: false, error: "no review" }); continue; }
    const qa = answersFile.entries[draft.id] ?? [];
    const improved = await improvePrompt(draft.draft, reviewEntry.review as never, qa, provider.complete, MODEL, { now: () => Date.now() });
    if (!improved) { out.push({ id: draft.id, task: draft.task, ok: false, error: "improvePrompt rejected" }); console.log(`${draft.id}: improvement failed`); continue; }
    out.push({
      id: draft.id, task: draft.task, omittedRequirement: draft.omittedRequirement, ok: true, model: MODEL,
      thinkingEffort: EFFORT, qa, improved: improved.text, usage: improved.usage, latency: improved.latency, promptVersion: improved.promptVersion,
    });
    console.log(`${draft.id}: improved prompt (${improved.text.length} chars)\n${improved.text}`);
  }
  await writeFile(path.join(OUT, "enhanced.json"), JSON.stringify({ meta: { generatedAt: new Date().toISOString(), model: MODEL, thinkingEffort: EFFORT }, results: out }, null, 2) + "\n");
}

const mode = process.argv[2];
if (mode === "review") await runReview();
else if (mode === "improve") await runImprove();
else { console.log("usage: review | improve"); process.exit(1); }
