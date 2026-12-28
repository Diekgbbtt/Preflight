import { describe, expect, it, vi } from "vitest";
import {
  deepFeedback,
  FeedbackService,
  answerEvent,
  deepReviewView,
  hashPrompt,
  EMPTY_DRAFT_QUESTION,
  openQuestions,
  parseAnswersMessage,
  SKIPPED_ANSWER,
  loadDeepSession,
  manifestRows,
  PROVIDER_LOADS_FACT,
  SCHEMA_VERSION,
  type ContextSource,
  type DeepFeedbackDeps,
  type DeepReviewRecord,
  type Event,
  type EventInput,
  type InstructionLoader,
  type ModelCapabilities,
  type ModelRequest,
  type Question,
  type Repository,
} from "../src/index";

class MemoryRepo<T> implements Repository<T> {
  events: Array<Event<T>> = [];
  async append(e: EventInput<T>): Promise<Event<T>> {
    const event = { ...e, schemaVersion: SCHEMA_VERSION, seq: this.events.length + 1 } as Event<T>;
    this.events.push(event);
    return event;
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

const caps = (over: Partial<ModelCapabilities> = {}): ModelCapabilities => ({
  structuredOutput: true,
  thinkingEffort: true,
  maxContextTokens: 200_000,
  cost: { inputPerMTok: 0, outputPerMTok: 0 },
  supportsInstructionFiles: true,
  ...over,
});

const reply = (body: object) => JSON.stringify({ issues: [], questions: [], assumptions: [], ...body });

const VAGUE = reply({
  issues: [{ quote: "fix the login", problem: "No target", suggestion: "Name the page" }],
  questions: [
    { question: "Which login page?", why: "Several exist", options: ["admin", "customer"] },
    { question: "What does broken mean?", why: "No symptom", options: [] },
  ],
  assumptions: ["The bug is in the web app"],
  // An old deep-v2 style reply: the parser drops the field (#91).
  contextGaps: ["No error message given"],
});

function setup(opts: { replies?: Array<string | ((req: ModelRequest) => string)>; caps?: Partial<ModelCapabilities>; sources?: ContextSource[]; instructions?: InstructionLoader } = {}) {
  const requests: ModelRequest[] = [];
  const replies = [...(opts.replies ?? [reply({})])];
  let n = 0;
  const reviews = new MemoryRepo<DeepReviewRecord>();
  const questions = new MemoryRepo<Question>();
  const deps: DeepFeedbackDeps = {
    provider: {
      capabilities: caps(opts.caps),
      validateProfile: () => ({ ok: true }),
      complete: vi.fn(async (req: ModelRequest) => {
        requests.push(req);
        const r = replies.length > 1 ? replies.shift()! : replies[0];
        return { text: typeof r === "function" ? r(req) : r, inputTokens: 10, outputTokens: 5, costUsd: 0.001 };
      }),
    },
    model: "sonnet",
    clock: { now: () => 1_700_000_000_000 },
    ids: () => `id${++n}`,
    reviews,
    questions,
    sources: () => opts.sources ?? [],
    redact: (text) => ({ text, count: 0 }),
    instructions: opts.instructions,
  };
  return { deps, requests, reviews, questions };
}

const input = { draftId: "d1", draft: "fix the login", folders: ["file:///w"] };

describe("deepFeedback", () => {
  it("clear prompt: one call, empty findings, persisted with manifest and prompt version", async () => {
    const { deps, requests, reviews, questions } = setup();
    const res = await deepFeedback(input, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(requests).toHaveLength(1);
    expect(res.review.issues).toEqual([]);
    expect(res.review.promptVersion).toBe("deep-v11");
    expect(res.review.contextManifest.sources[0].source).toBe("draft");
    expect(reviews.events).toHaveLength(1);
    expect(reviews.events[0]).toMatchObject({ id: res.reviewId, draftId: "d1", ts: "2023-11-14T22:13:20.000Z" });
    expect(questions.events).toHaveLength(0);
  });

  it("forwards every ranked missing leaf attribute and its sentences to the deep reviewer", async () => {
    const { deps, requests } = setup();
    const res = await deepFeedback({
      ...input,
      missingLeafAttributes: [
        { detail: "functional", leaf: "Capability", sentences: ["Fix the login."] },
        { detail: "target", leaf: "Surface", sentences: [] },
      ],
    }, deps);
    expect(res.ok).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0].user).toContain("<missing-leaf-attributes>");
    expect(requests[0].user).toContain("functional / Capability:\n- Fix the login.");
    expect(requests[0].user).toContain("target / Surface:\n(no matching draft sentence)");
  });

  it("vague prompt: issues and assumptions kept, each question persisted", async () => {
    const { deps, questions } = setup({ replies: [VAGUE] });
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(res.review.issues[0].quote).toBe("fix the login");
    expect(res.review.assumptions).toEqual(["The bug is in the web app"]);
    expect(res.review).not.toHaveProperty("contextGaps");
    expect(questions.events.map((q) => [q.question, q.reviewId, q.draftId])).toEqual([
      ["Which login page?", res.reviewId, "d1"],
      ["What does broken mean?", res.reviewId, "d1"],
    ]);
  });

  it("missing context: a referenced file that does not exist is a manifest fact, not a review field (#91)", async () => {
    const missing: ContextSource = {
      id: "prompt-files",
      priority: 80,
      collect: async () => ({ fragments: [], omittedReason: "empty", details: { files: 0, missing: 1, ambiguous: 0, excluded: 0 } }),
    };
    const { deps, requests } = setup({ sources: [missing] });
    const res = await deepFeedback({ ...input, draft: "update @core/src/gate.ts" }, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(res.review.contextManifest.sources.find((s) => s.source === "prompt-files")?.details).toMatchObject({ missing: 1 });
    expect(requests[0].user).toContain("missing=1");
  });

  it("answers change the next deep review", async () => {
    const second = (req: ModelRequest) =>
      req.user.includes("A: the admin login") ? reply({ assumptions: ["admin login"] }) : reply({ assumptions: ["unknown page"] });
    const { deps, requests, questions } = setup({ replies: [VAGUE, second] });
    await deepFeedback(input, deps);
    const asked = questions.events.find((q) => q.question === "Which login page?")!;
    await questions.append({ ...asked, answer: { text: "the admin login", option: 0, answeredAt: "2023-11-14T22:14:00.000Z" } });

    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(requests[1].user).toContain("<qa>\nQ: Which login page?\nA: the admin login\n</qa>");
    expect(requests[1].user).not.toContain("What does broken mean?"); // unanswered questions are not Q&A
    expect(res.review.assumptions).toEqual(["admin login"]);
  });

  it("answers and skips from the webview message reach the next round (#15)", async () => {
    const { deps, requests, questions } = setup({ replies: [VAGUE, reply({})] });
    const first = await deepFeedback(input, deps);
    if (!first.ok) throw new Error(first.error.code);
    const open = openQuestions((await loadDeepSession("d1", deps)).questions);
    const [page, broken] = open;
    const parsed = parseAnswersMessage(
      { type: "answers", draftId: "d1", answers: [{ id: page.id, option: 0 }, { id: broken.id, skip: true }] },
      { draftId: "d1", open },
    );
    if (!parsed.ok) throw new Error(parsed.reason);
    for (const a of parsed.answers) await questions.append(answerEvent(open.find((q) => q.id === a.id)!, a, "2026-11-26T10:05:00.000Z"));

    expect(openQuestions((await loadDeepSession("d1", deps)).questions)).toEqual([]);
    await deepFeedback(input, deps);
    expect(requests[1].user).toContain(`<qa>\nQ: Which login page?\nA: admin\n\nQ: What does broken mean?\nA: ${SKIPPED_ANSWER}\n</qa>`);
  });

  it("stores the prompt hash, so the view is ready for this draft and stale after an edit (#47)", async () => {
    const { deps } = setup({ replies: [VAGUE] });
    await deepFeedback(input, deps);
    const { latest, questions } = await loadDeepSession("d1", deps);
    expect(latest?.promptHash).toBe(hashPrompt(input.draft));
    expect(deepReviewView({ review: latest, questions, draft: input.draft })).toMatchObject({ state: "ready", actionable: true });
    expect(deepReviewView({ review: latest, questions, draft: `${input.draft} on the admin page` }).state).toBe("stale");
  });

  it("stops before the model call when the bundle exceeds the budget", async () => {
    const { deps } = setup({ caps: { maxContextTokens: 3 } });
    const res = await deepFeedback(input, deps);
    expect(res).toMatchObject({ ok: false, error: { code: "context-too-large", action: "reduce-context" } });
    expect(deps.provider.complete).not.toHaveBeenCalled();
  });

  it("skips the instruction loader and records in the manifest that the provider loads them itself", async () => {
    const load = vi.fn(async () => ({ text: "x", files: [] }));
    const { deps } = setup({ caps: { supportsInstructionFiles: false }, instructions: { load } });
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(load).not.toHaveBeenCalled();
    expect(res.review.contextManifest.sources).toContainEqual(expect.objectContaining({ source: "instructions", included: false, omittedReason: "unsupported", details: { providerLoads: true } }));
    expect(manifestRows(res.review.contextManifest).find((r) => r.label === "the project instruction files")?.facts).toEqual([PROVIDER_LOADS_FACT]);
  });

  it("puts loaded instructions in the system prompt and their files in the manifest", async () => {
    const load = vi.fn(async () => ({
      text: "<project-instructions>use pnpm</project-instructions>",
      files: [{ displayPath: "AGENTS.md", relativePath: "AGENTS.md", folder: "file:///w", bytes: 40, tokens: 10, included: true, truncated: false, redactions: 0 }],
    }));
    const { deps, requests } = setup({ instructions: { load } });
    deps.instructionConfig = { instructionFileNames: ["AGENTS.md"], shareCode: true };
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(load).toHaveBeenCalledWith(["file:///w"], "fix the login", { instructionFileNames: ["AGENTS.md"], shareCode: true });
    expect(requests[0].system).toContain("use pnpm");
    expect(res.review.contextManifest.sources.map((s) => s.source)).toContain("instructions:AGENTS.md");
  });

  it("keeps quotes that the model echoes with the CLI adapter's zero-width space (#56)", async () => {
    const { deps, requests } = setup({
      // What the model sees after the adapter neutralizes stdin.
      replies: [reply({ issues: [{ quote: "@​.env", problem: "secret file", suggestion: "remove it" }] })],
    });
    const res = await deepFeedback({ ...input, draft: "print @.env" }, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(requests[0].user).toContain("print @.env");
    expect(res.review.issues[0].quote).toBe("@.env");
  });

  it("returns invalid-response and stores nothing when the reply is not a review", async () => {
    const { deps, reviews } = setup({ replies: ["sorry, I cannot help"] });
    const res = await deepFeedback(input, deps);
    expect(res).toMatchObject({ ok: false, error: { code: "invalid-response" } });
    expect(reviews.events).toHaveLength(0);
  });

  it("stores the session slice the model saw", async () => {
    const session: ContextSource = {
      id: "session-slice",
      priority: 85,
      collect: async () => ({
        fragments: [{ source: "session-slice", priority: 85, content: "turn 1: npm test failed", tokens: 6, provenance: { kind: "session", truncated: false, chars: 23, redactions: 0 } }],
      }),
    };
    const { deps, requests } = setup({ sources: [session] });
    const res = await deepFeedback({ ...input, sessionId: "agent-1" }, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(requests[0].user).toContain("<session>\nturn 1: npm test failed\n</session>");
    expect(res.review.sessionSlice).toEqual({ content: "turn 1: npm test failed", tokens: 6, truncated: false });
    expect(res.review.sessionId).toBe("agent-1");
  });
});

describe("instruction files and consent (#48)", () => {
  it("skips the loader and says why when code sharing is off", async () => {
    const load = vi.fn(async () => ({ text: "x", files: [] }));
    const { deps } = setup({ instructions: { load } });
    deps.instructionConfig = { instructionFileNames: ["AGENTS.md"], shareCode: false };
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(load).not.toHaveBeenCalled();
    expect(manifestRows(res.review.contextManifest)).toContainEqual({ label: "the project instruction files", tokens: 0, status: "left out", reason: "the privacy settings exclude code", facts: [] });
  });

  it("adds no instructions entry when no loader is wired", async () => {
    const { deps } = setup();
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(res.review.contextManifest.sources.some((s) => s.source === "instructions")).toBe(false);
  });

  it("keeps design files apart from instruction files in the manifest", async () => {
    const file = { relativePath: "x", folder: "file:///w", bytes: 10, tokens: 3, included: true, truncated: false, redactions: 0 };
    const load = vi.fn(async () => ({
      text: "blocks",
      files: [
        { ...file, displayPath: "AGENTS.md" },
        { ...file, displayPath: "docs/ARCHITECTURE.md", kind: "docs" as const },
      ],
    }));
    const { deps } = setup({ instructions: { load } });
    deps.instructionConfig = { instructionFileNames: ["AGENTS.md"], designFileNames: ["ARCHITECTURE.md"], shareCode: true };
    const res = await deepFeedback(input, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(res.review.contextManifest.sources.map((s) => s.source)).toEqual(expect.arrayContaining(["instructions:AGENTS.md", "docs:docs/ARCHITECTURE.md"]));
  });
});

describe("empty draft", () => {
  it("asks one fixed question without a model call and stores it like any round", async () => {
    const { deps, reviews, questions } = setup();
    const res = await deepFeedback({ ...input, draft: "  \n " }, deps);
    if (!res.ok) throw new Error(res.error.code);
    expect(deps.provider.complete).not.toHaveBeenCalled();
    expect(res.review.questions).toEqual([EMPTY_DRAFT_QUESTION]);
    expect(res.review.usage).toEqual({ inputTokens: 0, outputTokens: 0, costUsd: 0 });
    expect(reviews.events).toHaveLength(1);
    expect(questions.events.map((q) => q.question)).toEqual(["What should the agent do?"]);
  });
});

describe("loadDeepSession", () => {
  it("returns the latest review and the latest state of each question in asking order", async () => {
    const { deps } = setup({ replies: [VAGUE] });
    await deepFeedback(input, deps);
    const [first] = (deps.questions as MemoryRepo<Question>).events;
    await deps.questions.append({ ...first, answer: { text: "admin", answeredAt: "t" } });
    const s = await loadDeepSession("d1", deps);
    expect(s.latest?.draftId).toBe("d1");
    expect(s.questions.map((q) => [q.question, q.answer?.text])).toEqual([
      ["Which login page?", "admin"],
      ["What does broken mean?", undefined],
    ]);
  });
});

describe("FeedbackService.deep", () => {
  it("runs deepFeedback with the service's clock and returns its result", async () => {
    const { deps, reviews } = setup({ replies: [VAGUE] });
    const { clock: _unused, ...rest } = deps;
    const res = await new FeedbackService({ now: () => Date.UTC(2026, 10, 28) }).deep(input, rest);
    if (!res.ok) throw new Error(res.error.code);
    expect(res.review.questions.map((q) => q.question)).toEqual(["Which login page?", "What does broken mean?"]);
    expect(reviews.events[0].ts).toBe("2026-11-28T00:00:00.000Z");
  });

  it("passes cancellation through", async () => {
    const { deps } = setup();
    const ctrl = new AbortController();
    ctrl.abort();
    const res = await new FeedbackService({ now: Date.now }).deep(input, deps, ctrl.signal);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("cancelled");
  });
});

describe("grounded options (#16)", () => {
  const LOOKUP = reply({
    questions: [
      { question: "Where is the assemble function?", why: "Locate the change", options: ["core/src/index.ts"] },
      { question: "What should happen on a timeout?", why: "No behaviour given", options: ["retry", "fail"] },
    ],
  });
  const grounding = { lookup: async () => ({ files: ["core/src/index.ts", "core/src/context.ts"], definitions: new Map([["assemble", ["core/src/context.ts"]]]) }) };

  it("replaces the options of lookup questions with real paths and marks them; the review keeps the model's options", async () => {
    const { deps, reviews, questions } = setup({ replies: [LOOKUP] });
    const res = await deepFeedback(input, { ...deps, grounding });
    if (!res.ok) throw new Error(res.error.code);
    expect(questions.events.map((q) => [q.options, q.optionsFrom])).toEqual([
      [["core/src/context.ts"], "workspace"],
      [["retry", "fail"], undefined],
    ]);
    expect(reviews.events[0].questions[0].options).toEqual(["core/src/index.ts"]);
    const view = deepReviewView({ review: reviews.events[0], questions: questions.events, draft: input.draft });
    expect(view.openQuestions[0].optionsFrom).toBe("workspace");
  });

  it("keeps the model's options when nothing is found or there is no grounding", async () => {
    for (const extra of [{ grounding: { lookup: async () => ({ files: [], definitions: new Map() }) } }, {}]) {
      const { deps, questions } = setup({ replies: [LOOKUP] });
      await deepFeedback(input, { ...deps, ...extra });
      expect(questions.events[0]).toMatchObject({ options: ["core/src/index.ts"] });
      expect(questions.events[0]).not.toHaveProperty("optionsFrom");
    }
  });
});

describe("cancellation after the model call", () => {
  it("does not ground or save a review cancelled while the model answered", async () => {
    const ctrl = new AbortController();
    const { deps, reviews, questions } = setup({ replies: [() => { ctrl.abort(); return VAGUE; }] });
    let looked = false;
    const res = await deepFeedback(input, { ...deps, grounding: { lookup: async () => { looked = true; return { files: [], definitions: new Map() }; } } }, ctrl.signal);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("cancelled");
    expect(looked).toBe(false);
    expect(reviews.events).toHaveLength(0);
    expect(questions.events).toHaveLength(0);
  });
});
