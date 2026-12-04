// Live check for #16 (grounded options): real deepFeedback() with the Claude provider (haiku) on the #18 drafts
// that produced lookup questions, with the grounding source on this repository.
// Billable: 6 `claude -p` calls (3 drafts x 2 samples). Context as in the #18 T0 runs: the draft and the
// top-level file names; no instruction files, so lookup questions are not answered away.
// The language service is not available here, so definitions come from `git grep`, as in the #63 evaluation.
//
// Build and run from the repository root:
//   npx esbuild scripts/live-check-grounded-options.ts --bundle --platform=node --format=esm \
//     --outfile=/tmp/live16.mjs --alias:vscode=./scripts/vscode-stub.ts
//   node /tmp/live16.mjs docs/measurements/live-check-16-2026-11-28/out.json
import { mkdir, writeFile } from "node:fs/promises";
import * as path from "node:path";
import {
  createClaudeProvider,
  deepFeedback,
  estimateTokens,
  isLookupQuestion,
  SCHEMA_VERSION,
  type ContextSource,
  type Event,
  type EventInput,
  type GroundingSource,
  type Question,
  type Repository,
} from "../core/src/index";
import { git } from "../extension/src/exec";
import { isExcludedPath, normalizePolicyPath } from "../extension/src/privacy";

class MemoryRepo<T> implements Repository<T> {
  events: Array<Event<T>> = [];
  async append(e: EventInput<T>) {
    const ev = { ...e, schemaVersion: SCHEMA_VERSION, seq: this.events.length + 1 } as Event<T>;
    this.events.push(ev);
    return ev;
  }
  async list() {
    return { events: this.events, skipped: 0 };
  }
  async byDraft(id: string) {
    return this.events.filter((e) => (e as { draftId?: string }).draftId === id);
  }
  async bySession(id: string) {
    return this.events.filter((e) => (e as { sessionId?: string }).sessionId === id);
  }
}

// The #18 drafts behind the 7 lookup questions of the #63 evaluation.
const DRAFTS = [
  { id: "d2", text: 'In @core/src/analyze.ts make the vague-verb rule also catch "handle" and "deal with". Add corpus lines for both.' },
  { id: "d5", text: "Why does assemble drop the git diff when the budget is small?" },
  { id: "d6", text: "Make the deep review faster and cheaper without making it worse." },
];
const SAMPLES = 2;

const root = process.cwd();
const outFile = path.resolve(process.argv[2]);
const listed = await git(root, ["ls-files"]);
if (!listed.ok) throw new Error("git ls-files failed");
// The same filter as deepGrounding: never offer secret files.
const files = listed.stdout.split("\n").filter(Boolean).filter((p) => !isExcludedPath(normalizePolicyPath(p)));
const notes = `Top-level entries: ${[...new Set(files.map((f) => f.split("/")[0]))].slice(0, 30).join(", ")}`;
const fileNames: ContextSource = {
  id: "file-names",
  priority: 20,
  collect: async () => ({
    fragments: [{ source: "file-names", priority: 20, content: notes, tokens: estimateTokens(notes), provenance: { kind: "prompt-file", truncated: false, chars: notes.length } }],
  }),
};

const grounding: GroundingSource = {
  async lookup(terms) {
    const definitions = new Map<string, string[]>();
    for (const t of terms.filter((t) => /^[A-Za-z_]\w*$/.test(t)).slice(0, 5)) {
      // POSIX ERE: no \s or \b in git grep -E.
      const res = await git(root, ["grep", "-l", "-E", `(function|const|class|interface|type|let)[[:space:]]+${t}([^[:alnum:]_]|$)`, "--", "core/src", "extension/src", "hook/src"]);
      const paths = res.ok ? res.stdout.split("\n").filter(Boolean) : [];
      if (paths.length) definitions.set(t, paths);
    }
    return { files, definitions };
  },
};

const provider = createClaudeProvider({ provider: "claude", model: "haiku", thinkingEffort: "medium" }, { claudePath: "claude" });
const out: unknown[] = [];
let cost = 0;
for (const d of DRAFTS) {
  for (let s = 1; s <= SAMPLES; s++) {
    const id = `${d.id}-s${s}`;
    const questions = new MemoryRepo<Question>();
    let n = 0;
    const res = await deepFeedback(
      { draftId: id, draft: d.text, folders: [] },
      {
        provider,
        model: "haiku",
        clock: { now: () => Date.now() },
        ids: () => `${id}-${++n}`,
        reviews: new MemoryRepo(),
        questions,
        sources: () => [fileNames],
        redact: (text) => ({ text, count: 0 }),
        grounding,
      },
    );
    if (!res.ok) {
      out.push({ id, draft: d.text, error: res.error.code });
      console.log(id, "error", res.error.code);
      continue;
    }
    cost += res.review.usage.costUsd;
    const rows = res.review.questions.map((q, i) => ({
      question: q.question,
      lookup: isLookupQuestion(q.question),
      modelOptions: q.options,
      shownOptions: questions.events[i].options,
      optionsFrom: questions.events[i].optionsFrom ?? "model",
    }));
    out.push({ id, draft: d.text, latencyMs: res.review.latency, costUsd: res.review.usage.costUsd, questions: rows });
    console.log(`${id}  ${rows.length} questions, ${rows.filter((r) => r.lookup).length} lookup, ${rows.filter((r) => r.optionsFrom === "workspace").length} grounded`);
    for (const r of rows.filter((r) => r.lookup)) console.log(`  ${r.question}\n    model:    ${r.modelOptions.join(" | ") || "(none)"}\n    shown:    ${r.shownOptions.join(" | ") || "(none)"}  [${r.optionsFrom}]`);
  }
}
await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify({ date: new Date().toISOString().slice(0, 10), model: "haiku", samples: SAMPLES, runs: out }, null, 2) + "\n");
console.log(`total cost $${cost.toFixed(4)}`);
