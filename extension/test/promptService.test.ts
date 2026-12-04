import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JsonlRepository } from "../src/repository";
import { PromptService, type DraftRecord } from "../src/promptService";

let dir: string;
let repo: JsonlRepository<DraftRecord>;
const service = (folderUri = "file:///a", onError?: () => void) =>
  new PromptService(repo, { folderUri, debounceMs: 300, now: () => Date.parse("2026-11-28T00:00:00Z"), onError });

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "preflight-drafts-"));
  repo = new JsonlRepository(path.join(dir, "drafts.jsonl"));
  vi.useFakeTimers();
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(dir, { recursive: true, force: true });
});

describe("PromptService", () => {
  it("saves once after typing pauses for 300 ms", async () => {
    const s = service();
    s.change("d1", "A");
    s.change("d1", "Ad");
    await vi.advanceTimersByTimeAsync(299);
    expect((await repo.list()).events).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    const { events } = await repo.list();
    expect(events.map((e) => [e.id, e.text, e.folderUri])).toEqual([["d1", "Ad", "file:///a"]]);
  });

  it("restores the latest draft for its own folder after a restart", async () => {
    const a = service("file:///a");
    await a.saveNow("d1", "first");
    await a.saveNow("d1", "second");
    await service("file:///b").saveNow("d2", "other folder");
    expect(await service("file:///a").load()).toEqual({ draftId: "d1", text: "second" });
    expect(await service("file:///b").load()).toEqual({ draftId: "d2", text: "other folder" });
    expect(await service("file:///c").load()).toBeNull();
  });

  it("an emptied or sent draft does not come back", async () => {
    const s = service();
    await s.saveNow("d1", "draft");
    await s.saveNow("d2", "");
    expect(await service().load()).toBeNull();
  });

  it("skips writes that would store nothing new", async () => {
    const s = service();
    await s.saveNow("d1", "");
    await s.saveNow("d1", "x");
    await s.saveNow("d1", "x");
    await s.saveNow("d1", "");
    await s.saveNow("d2", "");
    expect((await repo.list()).events.map((e) => e.text)).toEqual(["x", ""]);
  });

  it("does not save again what it just restored", async () => {
    await service().saveNow("d1", "kept");
    const s = service();
    await s.load();
    await s.saveNow("d1", "kept");
    expect((await repo.list()).events).toHaveLength(1);
  });

  it("flush writes the pending save immediately", async () => {
    const s = service();
    s.change("d1", "unsaved");
    await s.dispose();
    expect((await repo.list()).events.map((e) => e.text)).toEqual(["unsaved"]);
  });

  it("clearHistory deletes stored drafts and drops a pending save", async () => {
    const s = service();
    await s.saveNow("d1", "x");
    s.change("d1", "y");
    expect(await s.clearHistory()).toEqual({ deleted: 1 });
    await vi.advanceTimersByTimeAsync(300);
    expect((await repo.list()).events).toHaveLength(0);
    await s.saveNow("d1", "x");
    expect((await repo.list()).events).toHaveLength(1);
  });

  it("reports storage failures without throwing or passing draft text", async () => {
    const onError = vi.fn();
    const broken = { append: async () => { throw new Error("disk full"); }, list: async () => { throw new Error("unreadable"); }, clear: async () => ({ deleted: 0 }) };
    const s = new PromptService(broken, { folderUri: "", onError });
    await s.saveNow("d1", "private text");
    expect(await s.load()).toBeNull();
    expect(onError.mock.calls).toEqual([["save"], ["load"]]);
    // A failed save is retried by the next identical save.
    await s.saveNow("d1", "private text");
    expect(onError).toHaveBeenCalledTimes(3);
  });
});
