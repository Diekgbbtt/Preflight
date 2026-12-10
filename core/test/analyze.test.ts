import { describe, expect, it } from "vitest";
import { analyze, findPathRefs } from "../src";

describe("analyze", () => {
  it("returns ranges that point at the flagged words", () => {
    const text = "Please improve the app";
    // The lexicon flags ambiguous nouns and chunks; "the app" is the match here, not the verb.
    const f = analyze(text).findings.find((f) => f.rule === "ambiguous-noun")!;
    expect(text.slice(f.range!.start, f.range!.end)).toBe("the app");
  });

  it("fires the ambiguous-noun note only when the shadowed attribute is absent", () => {
    // "validation" is in the lexicon; the draft gives no invalid/required signal, so the note fires.
    expect(analyze("Please improve validation").findings.filter((f) => f.rule === "ambiguous-noun").map((f) => f.message)).toContain('"validation" is ambiguous here. state what goes in, what comes out and what must hold.');
    // The same word with the attribute present earns no note.
    expect(analyze("Change the button label from Save to Submit in src/form.ts and update the test; npm test must pass.")
      .findings.some((f) => f.rule === "ambiguous-noun")).toBe(false);
    // A synonym the old vague-word list never contained still earns the note.
    expect(analyze("Fix the stuff in the export").findings.some((f) => f.message.includes('"stuff"'))).toBe(true);
    // An entry must not suppress itself: "the existing code" with no concrete behaviour statement fires.
    expect(analyze("Fix the existing code").findings.some((f) => f.message.includes('"the existing code"'))).toBe(true);
  });

  it("flags paths that don't exist in the workspace", () => {
    const a = analyze("Fix the date bug in src/utils/date.ts so that tests pass", {
      fileExists: (p) => p !== "src/utils/date.ts",
    });
    expect(a.findings.map((f) => f.rule)).toContain("missing-file");
  });

  it("checks a mention without its @ and says it is a mention (#85)", () => {
    const checked: Array<[string, string]> = [];
    analyze("Fix the crash in @core/src/analyze.ts when the prompt is empty", {
      fileExists: (ref, kind) => {
        checked.push([ref, kind]);
        return true;
      },
    });
    expect(checked).toEqual([["core/src/analyze.ts", "mention"]]);
  });

  it("names the path, not the @, when a mention is missing (#85)", () => {
    const text = "Fix the crash in @core/src/nope.ts when the prompt is empty";
    const f = analyze(text, { fileExists: () => false }).findings.find((f) => f.rule === "missing-file")!;
    expect(f.message).toBe('"core/src/nope.ts" was not found in this workspace. Check the name or path.');
    expect(text.slice(f.range!.start, f.range!.end)).toBe("core/src/nope.ts");
  });

  it("counts a path under a dot-directory as the target (#85)", () => {
    expect(analyze("Pin Node 20 in .github/workflows/verify.yml").dimensions.target).toBe(25);
  });

  it("offers recently changed files as candidates", () => {
    const a = analyze("fix the bug", { recentFiles: ["src/a.ts", "src/b.ts"] });
    expect(a.questions.join(" ")).toContain("`src/a.ts`");
  });

  it("asks at most three questions", () => {
    expect(analyze("Improve everything and deploy to production").questions.length).toBeLessThanOrEqual(3);
  });

  it("does not ask questions for clear prompts", () => {
    expect(analyze("Rename getUser to fetchUser in src/api.ts").questions).toEqual([]);
  });

  it("scores 0-100 from four dimensions", () => {
    const a = analyze("Improve the app");
    const d = a.dimensions;
    expect(a.score).toBe(d.target + d.action + d.scope + d.done);
  });
});

describe("findPathRefs", () => {
  it("finds files and folders but not framework names", () => {
    const refs = findPathRefs("Move src/auth/jwt.ts and ./lib/ into /api/users, using Node.js and and/or logic").map((r) => r.text);
    expect(refs).toEqual(expect.arrayContaining(["src/auth/jwt.ts", "./lib/", "/api/users"]));
    expect(refs).not.toContain("Node.js");
    expect(refs).not.toContain("and/or");
  });

  it("reads mentions like the prompt-files policy and leaves out the @ (#85)", () => {
    const text = 'See @core/src/analyze.ts, @README.md and @"docs/user guide.md", then @core/test/ and src/app.ts.';
    const refs = findPathRefs(text).sort((a, b) => a.start - b.start);
    expect(refs.map(({ text, kind }) => [text, kind])).toEqual([
      ["core/src/analyze.ts", "mention"],
      ["README.md", "mention"],
      ["docs/user guide.md", "mention"],
      ["core/test/", "mention"],
      ["src/app.ts", "path"],
    ]);
    for (const r of refs) expect(text.slice(r.start, r.end)).toBe(r.text);
  });

  it("finds paths under dot-directories (#85)", () => {
    const refs = findPathRefs("Edit .github/workflows/verify.yml, @.github/workflows/ci.yml and .github/ISSUE_TEMPLATE").map((r) => r.text);
    expect(refs).toEqual(expect.arrayContaining([".github/workflows/verify.yml", ".github/workflows/ci.yml", ".github/ISSUE_TEMPLATE"]));
  });

  it("ignores @ tokens that are not paths", () => {
    expect(findPathRefs("Thanks @john.doe, ask @claude, install @types/node and mail dev@example.com")).toEqual([]);
  });
});
