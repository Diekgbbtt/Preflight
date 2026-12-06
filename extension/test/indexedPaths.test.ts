import { describe, expect, it } from "vitest";
import { indexedPathExists } from "../src/indexedPaths";
import { resolvePromptFileRefs, type WorkspaceRoot } from "../src/promptFiles";

// WorkspaceIndex keeps lowercase workspace-relative paths.
const files = ["core/src/analyze.ts", ".github/workflows/verify.yml", "readme.md", "docs/user guide.md"];

describe("indexedPathExists", () => {
  it.each([
    "core/src/analyze.ts",
    ".github/workflows/verify.yml",
    "README.md",
    "./core/src/analyze.ts",
    "core\\src\\analyze.ts",
    "docs/user guide.md",
    "core/src/",
    ".github/workflows",
  ])("finds the mention %s from the workspace root (#85)", (ref) => {
    expect(indexedPathExists(files, ref, "mention")).toBe(true);
  });

  it.each(["core/src/nope.ts", "src/analyze.ts", "analyze.ts", "core/lib/"])("reports the mention %s as missing", (ref) => {
    expect(indexedPathExists(files, ref, "mention")).toBe(false);
  });

  it("lets a plain path name the end of a workspace path", () => {
    expect(indexedPathExists(files, "src/analyze.ts", "path")).toBe(true);
    expect(indexedPathExists(files, "analyze.ts", "path")).toBe(true);
    expect(indexedPathExists(files, ".github/workflows/verify.yml", "path")).toBe(true);
    expect(indexedPathExists(files, "src/nope.ts", "path")).toBe(false);
  });

  it.each(["mention", "path"] as const)("never reports a path the index skips as missing (%s)", (kind) => {
    expect(indexedPathExists(files, "dist/extension.js", kind)).toBe(true);
    expect(indexedPathExists(files, "packages/a/node_modules/vitest/package.json", kind)).toBe(true);
  });

  it.each(["../other/app.ts", "/etc/hosts.txt", "C:/Users/x/app.ts"])("never reports the outside mention %s as missing", (ref) => {
    expect(indexedPathExists(files, ref, "mention")).toBe(true);
  });

  it("agrees with resolvePromptFileRefs on which mentions are missing (#85)", async () => {
    const root: WorkspaceRoot = { uri: "file:///repo", fsPath: "/repo" };
    const onDisk = ["core/src/analyze.ts", ".github/workflows/verify.yml", "README.md", ".env"];
    const refs = [
      "core/src/analyze.ts",
      "./core/src/analyze.ts",
      ".github/workflows/verify.yml",
      "README.md",
      ".env",
      "core/src/nope.ts",
      "src/analyze.ts",
      "analyze.ts",
      "../outside.ts",
    ];
    const disk = new Set(onDisk.map((p) => `/repo/${p}`));
    const resolved = await resolvePromptFileRefs(refs, [root], async (p) => disk.has(p), async (p) => p);
    const index = onDisk.map((p) => p.toLowerCase());
    expect(refs.filter((ref) => !indexedPathExists(index, ref, "mention"))).toEqual(resolved.missing);
    expect(resolved.missing).toEqual(["core/src/nope.ts", "src/analyze.ts", "analyze.ts"]);
  });
});
