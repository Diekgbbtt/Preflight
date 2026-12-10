import { describe, expect, it } from "vitest";
// Schema-first import: this file's first import evaluates schema.ts before review.ts.
// It reproduces the D1 schema/review import cycle: before extractJson moved into schema.ts
// this file failed with "ReferenceError: Cannot access 'RUBRIC_TEXT' before initialization".
import { DEEP_REPLY_SCHEMA, LAYERED_REPLY_SCHEMA, hashPrompt } from "../src/schema";
import { DETAIL_BANDS, analyze, buildImprovedPromptRequest, buildReviewRequest, detailChecklists, extractJson, parseCliOutput, parseDeepReview, parseLayeredScore, type ModelRunner, type ModelUsage, type ScoreMeta } from "../src";

describe("schema module standalone import", () => {
  it("exposes the rubric, hash and parser without review.ts evaluating first", () => {
    expect(detailChecklists()).toContain("target (where it lives)");
    expect(hashPrompt("hello")).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
  });
});

describe("hashPrompt", () => {
  it.each([
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["hello", "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"],
    ["  hello\r\nworld  ", "26c60a61d01db5836ca70fefd44a6a016620413c8ef5f259a6c5612d4f79d3b8"],
    ["Target: src/a.ts\nAction: add a test", "380c8cdb25423d97431861938064739609ddfdc729ab81fafa996983e36fbba8"],
  ])("hashes %j to the known vector", (text, expected) => {
    expect(hashPrompt(text)).toBe(expected);
  });
});

describe("parseLayeredScore issues and questions", () => {
  const prompt = "Improve the app";
  const meta: ScoreMeta = { provider: "stub", model: "sonnet", thinkingEffort: "low", scoredAt: "2026-01-01T00:00:00.000Z" };
  /** Tops and labels that agree with the count-derived bands, so the cross-check stays out of the way. */
  const quietReply = (extra: Record<string, unknown>) => JSON.stringify({
    dimensions: { context: 0, changeReq: 0, successCriterions: 0 },
    detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
    attributes: { systemContext: [], taskContext: [], functional: [], nonFunctional: [], target: [], consequents: [], successCriterions: [] },
    ...extra,
  });

  it("keeps score, issues and questions from a valid reply", () => {
    const r = parseLayeredScore(quietReply({
      issues: [{ quote: "the app", problem: "Too broad", suggestion: "Name a page" }],
      questions: ["Which page?"],
    }), prompt, meta);
    expect(r?.score).toBe(0);
    expect(r?.level).toBe("vague");
    expect(r?.issues).toEqual([{ quote: "the app", range: { start: 8, end: 15 }, problem: "Too broad", suggestion: "Name a page" }]);
    expect(r?.questions).toEqual(["Which page?"]);
  });

  it("drops a quote that is not a substring of the prompt but keeps the issue", () => {
    const r = parseLayeredScore(quietReply({
      issues: [{ quote: "not in the prompt", problem: "Missing", suggestion: "Fix" }],
    }), prompt, meta);
    expect(r?.issues[0]).toEqual({ quote: undefined, range: undefined, problem: "Missing", suggestion: "Fix" });
  });

  it("caps issues and questions at 20 and drops empty problems", () => {
    const issue = (p: string) => ({ problem: p, suggestion: "Fix" });
    const issues = Array.from({ length: 21 }, (_, i) => issue(`i${i}`));
    issues.splice(1, 0, issue(""));
    const questions: Array<string | number> = Array.from({ length: 22 }, (_, i) => `q${i}`);
    questions.splice(1, 0, 2);
    const r = parseLayeredScore(quietReply({ issues, questions }), prompt, meta);
    expect(r?.issues.map((i) => i.problem)).toEqual(Array.from({ length: 20 }, (_, i) => `i${i}`));
    expect(r?.questions).toEqual(Array.from({ length: 20 }, (_, i) => `q${i}`));
  });

  it("yields no score without throwing on malformed text", () => {
    for (const text of ["sorry, no", "{", '{"dimensions":null}', '{"dimensions":{"context":20,"changeReq":0,"successCriterions":0}} {"verdict":"ready"}']) {
      expect(parseLayeredScore(text, prompt, meta), text).toBeNull();
    }
  });

  it("rejects the whole reply when a top breaks shape, and keeps nothing partial", () => {
    const text = JSON.stringify({
      dimensions: { context: "25", changeReq: 0, successCriterions: 0 },
      detail: { systemContext: 0, taskContext: 0, functional: 0, nonFunctional: 0, target: 0, consequents: 0 },
      issues: [{ problem: "Still an issue", suggestion: "Fix" }],
      questions: ["What?"],
    });
    expect(parseLayeredScore(text, prompt, meta)).toBeNull();
  });

  it("reads fenced JSON wrapped in prose and keeps duplicate quotes", () => {
    const text = 'Here you go:\n```json\n' + quietReply({
      issues: [{ quote: "the app", problem: "First", suggestion: "Fix" }, { quote: "the app", problem: "Second", suggestion: "Fix" }],
    }) + '\n```\nHope that helps!';
    const r = parseLayeredScore(text, prompt, meta);
    expect(r?.score).toBe(0);
    expect(r?.issues.map((i) => i.problem)).toEqual(["First", "Second"]);
    expect(r?.issues[0].range).toEqual({ start: 8, end: 15 });
  });
});

describe("parseDeepReview", () => {
  const prompt = "Fix the login bug";
  const usage = { inputTokens: 100, outputTokens: 20, costUsd: 0.001 };
  const meta: { usage: ModelUsage; latency: number } = { usage, latency: 42 };

  it("builds a full DeepReview with versions and injected usage", () => {
    const text = JSON.stringify({
      dimensions: { context: 20, changeReq: 20, target: 20, scope: 20, successCriterions: 20 },
      confidence: 0.7,
      issues: [{ quote: "login bug", problem: "No expected result", suggestion: "Describe what should happen" }],
      questions: [{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error message", ""] }],
      improvedPrompt: "Fix [which bug?]",
      assumptions: ["The bug is in the client"],
      contextGaps: ["No error text"],
      ready: false,
    });
    const r = parseDeepReview(text, prompt, meta);
    expect(r).not.toHaveProperty("score");
    expect(r).not.toHaveProperty("improvedPrompt");
    expect(r.issues).toHaveLength(1);
    expect(r.questions).toEqual([{ question: "What should happen?", why: "Done needs a goal", options: ["Redirect", "Error message", ""] }]);
    expect(r.assumptions).toEqual(["The bug is in the client"]);
    expect(r).not.toHaveProperty("contextGaps");
    expect(r.ready).toBe(false);
    expect(r.usage).toEqual(usage);
    expect(r.latency).toBe(42);
    expect(r.promptVersion).toBe("v1");
  });

  it("keeps ready only when it is a boolean", () => {
    const withReady = (ready: unknown) => JSON.stringify({ questions: [], ready });
    expect(parseDeepReview(withReady(true), prompt, meta).ready).toBe(true);
    expect(parseDeepReview(withReady("yes"), prompt, meta).ready).toBeUndefined();
    expect(parseDeepReview(withReady(1), prompt, meta).ready).toBeUndefined();
    expect(parseDeepReview(JSON.stringify({ questions: [] }), prompt, meta).ready).toBeUndefined();
  });

  it("caps deep issues at 3 and keeps every assumption", () => {
    const text = JSON.stringify({
      issues: Array.from({ length: 5 }, (_, i) => ({ problem: `i${i}`, suggestion: "Fix" })),
      assumptions: Array.from({ length: 6 }, (_, i) => `a${i}`),
    });
    const r = parseDeepReview(text, prompt, meta);
    expect(r.issues.map((i) => i.problem)).toEqual(["i0", "i1", "i2"]);
    expect(r.assumptions).toHaveLength(6);
  });

  it("drops a question with empty text and fills missing why and options", () => {
    const text = JSON.stringify({
      questions: [{ question: "", why: "x" }, { question: "Keep me" }, { why: "no question" }, "flat string"],
    });
    const r = parseDeepReview(text, prompt, meta);
    expect(r.questions).toEqual([{ question: "Keep me", why: "", options: [] }]);
  });

  it("caps questions at 20, options at 3, and keeps only string options", () => {
    const q = (n: number) => ({ question: `q${n}`, options: ["a", 1, "b", "c", "d"] });
    const text = JSON.stringify({
      questions: Array.from({ length: 21 }, (_, i) => q(i)),
    });
    const r = parseDeepReview(text, prompt, meta);
    expect(r.questions.map((x) => x.question)).toEqual(Array.from({ length: 20 }, (_, i) => `q${i}`));
    expect(r.questions[0].options).toEqual(["a", "b", "c"]);
  });

  it("keeps only strings in assumptions and drops a context gaps list (#91)", () => {
    const text = JSON.stringify({
      assumptions: ["ok", 5],
      contextGaps: [null, "gap"],
    });
    const r = parseDeepReview(text, prompt, meta);
    expect(r.assumptions).toEqual(["ok"]);
    expect(r).not.toHaveProperty("contextGaps");
  });

  it("returns a safe empty review without throwing on malformed text", () => {
    for (const text of ["sorry, no", '{"context":5.5}', "[]", '{"questions":"no"}', '{"context":20,"changeReq":15,"target":15,"scope":15,"successCriterions":15} {"context":5,"changeReq":5,"target":5,"scope":5,"successCriterions":5}']) {
      const r = parseDeepReview(text, prompt, meta);
      expect(r, text).toEqual({ issues: [], questions: [], assumptions: [], usage, latency: 42, promptVersion: "v1" });
    }
  });

  it("ignores dimensions and keeps issues", () => {
    const text = JSON.stringify({ dimensions: { context: 30, changeReq: 20, target: 20, scope: 20, successCriterions: 20 }, issues: [{ problem: "Still here", suggestion: "Fix" }] });
    const r = parseDeepReview(text, prompt, meta);
    expect(r).not.toHaveProperty("score");
    expect(r.issues.map((i) => i.problem)).toEqual(["Still here"]);
  });
});

describe("extractJson", () => {
  it("throws on replies without JSON", () => {
    expect(() => extractJson("sorry, no")).toThrow();
  });
});

describe("buildReviewRequest", () => {
  const prompt = "Improve the app";

  it("includes the detail checklists and the layered reply schema once in the system prompt", () => {
    const req = buildReviewRequest(prompt, "sonnet");
    const checklists = detailChecklists();
    expect(req.system.match(new RegExp(checklists.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))).toHaveLength(1);
    expect(req.system.match(new RegExp(LAYERED_REPLY_SCHEMA.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))).toHaveLength(1);
  });

  it("keeps the rubric out of the user message", () => {
    const req = buildReviewRequest(prompt, "sonnet");
    expect(req.user).not.toContain(detailChecklists());
    expect(req.user).toContain(`<prompt>\n${prompt}\n</prompt>`);
  });

  it("keeps the analysis notes and project notes in the user message", () => {
    const req = buildReviewRequest(prompt, "sonnet", { analysis: analyze(prompt), projectNotes: "Files: a.ts" });
    expect(req.user).toContain("The user already sees these rule-based notes.");
    expect(req.user).toContain("Files: a.ts");
  });

  // Guard for the #56 privacy boundary (ADR 0001): the CLI mention parser is
  // only neutralized on stdin, so our own system prompts must never gain a
  // mention token. Flag values are not expanded today; this keeps it true.
  it("keeps @ mention tokens out of the built system prompts", () => {
    const emptyDeepReview = {
      issues: [],
      questions: [],
      assumptions: [],
      usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 },
      latency: 0,
      promptVersion: "v1",
    };
    const systems = [
      buildReviewRequest(prompt, "sonnet").system,
      buildImprovedPromptRequest(prompt, emptyDeepReview, [], "sonnet").system,
    ];
    for (const system of systems) {
      expect(system).not.toMatch(/@[A-Za-z0-9_.~\\/-]/);
    }
  });
});

describe("rubric and reply schemas", () => {
  it("gives each detail line its declared anchor numbers", () => {
    const lines = detailChecklists().split("\n");
    expect(lines).toHaveLength(6);
    for (const line of lines) {
      const detail = line.replace(/^- /, "").split(/\s/)[0] as keyof typeof DETAIL_BANDS;
      // The band text is the single source of the anchors; each line renders it verbatim.
      expect(line).toContain(DETAIL_BANDS[detail].bands);
      expect(line).toContain("0 = ");
      expect(line).toContain("20 = ");
    }
  });

  it("pins the layered reply schema", () => {
    expect(LAYERED_REPLY_SCHEMA).toMatchInlineSnapshot(
      `"{"dimensions":{"context":0-20,"changeReq":0-20,"successCriterions":0-20},"detail":{"systemContext":0-20,"taskContext":0-20,"functional":0-20,"nonFunctional":0-20,"target":0-20,"consequents":0-20},"attributes":{"systemContext":["labels"],"taskContext":["labels"],"functional":["labels"],"nonFunctional":["labels"],"target":["labels"],"consequents":["labels"],"successCriterions":["labels"]},"confidence":0-1,"issues":[{"quote":"exact words from the prompt or empty","problem":"max 15 words","suggestion":"max 20 words"}],"questions":["max 20 short questions to the user"]}"`,
    );
  });

  it("pins the deep reply schema", () => {
    expect(DEEP_REPLY_SCHEMA).toMatchInlineSnapshot(
      `"{"issues":[{"quote":"exact words from the prompt or empty","problem":"what is missing and why it matters","suggestion":"how to fix it"}],"questions":[{"question":"...","why":"why the agent needs it","options":["max 3 choices"]}],"assumptions":["..."],"ready":true|false}"`,
    );
  });
});

describe("analyze hardBlock", () => {
  it("is true only when a finding has severity error", () => {
    const a = analyze("Deploy with the API key sk-1234567890abcdefghij");
    expect(a.findings.some((f) => f.severity === "error")).toBe(true);
    expect(a.hardBlock).toBe(true);
    expect(analyze("Add a test for login in src/login.ts").hardBlock).toBe(false);
  });

  it("derives levels from the shared levelForScore thresholds", () => {
    expect(analyze("Add a test for login in src/login.ts").level).toBe("clear");
    expect(analyze("Fix the bug in the payment module").level).toBe("needs-work");
    expect(analyze("Improve it").level).toBe("vague");
  });
});

describe("parseCliOutput", () => {
  it("reads result, tokens and cost from claude -p JSON", () => {
    const r = parseCliOutput(
      JSON.stringify({ result: "{}", total_cost_usd: 0.0002, usage: { input_tokens: 2, cache_creation_input_tokens: 954, output_tokens: 9 } }),
    );
    expect(r).toEqual({ text: "{}", inputTokens: 956, outputTokens: 9, costUsd: 0.0002 });
  });
});
