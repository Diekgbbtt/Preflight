import { describe, expect, it } from "vitest";
import { groundOptions, isLookupQuestion, lookupTerms, rankCandidates } from "../src/index";

describe("isLookupQuestion (#16)", () => {
  it.each([
    ["Where is the assemble function?", true],
    ["Which file holds the prompt corpus?", true],
    ["Where are the deep review results stored?", true],
    ["Where does assemble live?", true],
    ["Where do the panel tests live?", true],
    ["Where should the new test go?", false],
    ["Where is the new config supposed to go?", false],
    ["Where are the new helpers going to live?", false],
    ["Which corpus file should receive the new lines?", true],
    ["Where does the warning appear in the panel?", false],
    ["Where is the corpus and how is it loaded?", false],
    ["What should happen on a timeout?", false],
  ])("%s → %s", (question, expected) => {
    expect(isLookupQuestion(question)).toBe(expected);
  });
});

describe("lookupTerms", () => {
  it("puts identifiers first, then content words without stop words", () => {
    expect(lookupTerms("Where is the `buildDeepPrompt` function for deepReview?")).toEqual(["buildDeepPrompt", "deepReview", "builddeepprompt", "deepreview"]);
    expect(lookupTerms("Where is the assemble function?")).toEqual(["assemble"]);
  });
});

describe("rankCandidates", () => {
  const files = ["docs/assemble.md", "core/test/context.test.ts", "core/src/index.ts", "core/src/context.ts", "node_modules/x/assemble.js", "core/src/assembleHelpers.ts"];

  it("puts definitions first, then exact names, then names that contain the term, at most 3", () => {
    const definitions = new Map([["assemble", ["core/src/context.ts"]]]);
    expect(rankCandidates(["assemble"], files, definitions)).toEqual(["core/src/context.ts", "docs/assemble.md", "core/src/assembleHelpers.ts"]);
  });

  it("orders source before tests before other files and skips node_modules", () => {
    expect(rankCandidates(["context"], files, new Map())).toEqual(["core/src/context.ts", "core/test/context.test.ts"]);
    expect(rankCandidates(["assemble"], ["node_modules/x/assemble.js"], new Map())).toEqual([]);
  });
});

describe("groundOptions", () => {
  const source = { lookup: async () => ({ files: ["core/src/context.ts"], definitions: new Map([["assemble", ["core/src/context.ts"]]]) }) };

  it("returns real paths for a lookup question", async () => {
    expect(await groundOptions("Where is the assemble function?", source)).toEqual(["core/src/context.ts"]);
  });

  it("does not look up other questions", async () => {
    let called = false;
    expect(await groundOptions("What should happen on a timeout?", { lookup: async () => { called = true; return { files: [], definitions: new Map() }; } })).toEqual([]);
    expect(called).toBe(false);
  });

  it("returns nothing when the lookup fails", async () => {
    expect(await groundOptions("Where is the assemble function?", { lookup: async () => { throw new Error("no rg"); } })).toEqual([]);
  });
});
