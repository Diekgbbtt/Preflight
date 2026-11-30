import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { PromptService, type DraftRecord } from "../src/promptService";
import { JsonlRepository } from "../src/repository";
import { PANEL_PROTOCOL_VERSION, parseWebviewMessage } from "../src/protocol";

it("debounces saves, restores the latest workspace draft and persists a cleared draft", async () => {
  const dir = await mkdtemp(join(tmpdir(), "preflight-drafts-"));
  const file = join(dir, "drafts.jsonl");
  const log = vi.fn();
  const create = (key = "workspace-a") => new PromptService(new JsonlRepository<DraftRecord>(file), key, log);
  vi.useFakeTimers();
  try {
    const prompts = create();
    await prompts.load();
    prompts.edit("first");
    await vi.advanceTimersByTimeAsync(299);
    expect((await create().load()).text).toBe("");
    prompts.edit("second\n");
    await vi.advanceTimersByTimeAsync(300);
    await prompts.flush();
    const draft = await create().load();
    expect(draft).toEqual(prompts.draft);
    expect(draft.text).toBe("second\n");
    expect(await new JsonlRepository<DraftRecord>(file).byDraft(draft.id)).toHaveLength(1);
    expect((await create("workspace-b").load()).text).toBe("");
    await prompts.clear();
    expect((await create().load("old webview draft")).text).toBe("");
    expect((await create().load()).id).not.toBe(draft.id);
    expect(log).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
    await rm(dir, { recursive: true, force: true });
  }
});

it("keeps edits made while loading and discards a pending save before Clear History", async () => {
  const dir = await mkdtemp(join(tmpdir(), "preflight-drafts-"));
  const file = join(dir, "drafts.jsonl");
  const makeRepo = () => new JsonlRepository<DraftRecord>(file);
  try {
    const existing = new PromptService(makeRepo(), "workspace", vi.fn());
    await existing.load("legacy text");
    await existing.flush();
    expect(existing.draft.text).toBe("legacy text");
    const repository = makeRepo();
    const restarted = new PromptService(repository, "workspace", vi.fn());
    const loading = restarted.load();
    restarted.edit("new text");
    expect((await loading).text).toBe("new text");
    await restarted.discard();
    await repository.clear();
    await restarted.flush();
    expect((await makeRepo().list()).events).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("accepts only supported versions and validates the payload of inbound messages", () => {
  expect(parseWebviewMessage({ version: PANEL_PROTOCOL_VERSION, type: "input", text: "example" }))
    .toEqual({ type: "input", text: "example" });
  expect(parseWebviewMessage({ type: "send" })).toBeUndefined();
  expect(parseWebviewMessage({ version: 999, type: "send" })).toBeUndefined();
  expect(parseWebviewMessage({ version: PANEL_PROTOCOL_VERSION, type: "input", text: ["example"] })).toBeUndefined();
  expect(parseWebviewMessage({ version: PANEL_PROTOCOL_VERSION, type: "ready", legacyText: false })).toBeUndefined();
});
