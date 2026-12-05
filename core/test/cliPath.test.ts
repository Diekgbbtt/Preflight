import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cliPresent } from "../src/cliPath";

describe("cliPresent", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "preflight-clipath-"));
  });

  it("finds a bare name on the given PATH", async () => {
    const dirB = path.join(dir, "b");
    await mkdir(dirB);
    await writeFile(path.join(dirB, "agent"), "#!/bin/sh\n");
    chmodSync(path.join(dirB, "agent"), 0o755);
    expect(cliPresent("agent", { env: { PATH: [path.join(dir, "a"), dirB].join(path.delimiter) } })).toBe(true);
  });

  it("returns false when no PATH directory holds the bare name", () => {
    expect(cliPresent("agent", { env: { PATH: path.join(dir, "a") } })).toBe(false);
    expect(cliPresent("agent", { env: { PATH: "" } })).toBe(false);
  });

  it("checks an absolute path on disk", async () => {
    const cli = path.join(dir, "agent");
    await writeFile(cli, "#!/bin/sh\n");
    expect(cliPresent(cli)).toBe(true);
    expect(cliPresent(path.join(dir, "missing"))).toBe(false);
  });

  it("resolves a relative separator path against the given cwd", async () => {
    await writeFile(path.join(dir, "agent"), "#!/bin/sh\n");
    expect(cliPresent("./agent", { cwd: dir })).toBe(true);
    expect(cliPresent("./agent", { cwd: path.join(dir, "nowhere") })).toBe(false);
  });

  it("rejects an empty or blank configured path", () => {
    expect(cliPresent("")).toBe(false);
    expect(cliPresent("   ")).toBe(false);
  });
});
