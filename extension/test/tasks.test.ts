import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { TaskService } from "@prompt-preflight/core";
import { JsonlRepository } from "../src/repository";

let dir: string;
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

const FOLDER = "file:///ws";

describe("task service over the real JSONL store", () => {
  it("skips corrupt lines and a trailing partial, and raises the sequence past them", async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-tasks-"));
    const file = path.join(dir, "tasks.jsonl");
    const valid1 = JSON.stringify({ id: "t1", ts: "2026-12-07T10:00:00.000Z", schemaVersion: 1, seq: 1, kind: "started", title: "Fix the login b", folderUri: FOLDER, draftId: "d1" });
    const valid2 = JSON.stringify({ id: "t1", ts: "2026-12-07T10:00:01.000Z", schemaVersion: 1, seq: 2, kind: "draft-updated", draftId: "d1", text: "Fix the login bug" });
    // A parseable but envelope-invalid partial tail with a high seq: an
    // interrupted write that must not block or reset the sequence.
    const partial = '{"id":"t2","seq":50}';
    await fs.writeFile(file, `${valid1}\nnot json at all\n\n${valid2}\n${partial}`, "utf8");
    const service = new TaskService(new JsonlRepository(file));
    const catalog = await service.catalog(FOLDER);
    expect(catalog.map(t => [t.taskId, t.title])).toEqual([["t1", "Fix the login b"]]);
    // The next append raises the sequence past the partial's numeric seq.
    const task = await service.initialize(FOLDER, "d3", "Fix the admin lo");
    const { events } = await new JsonlRepository(file).list();
    const appended = events.find(e => e.id === task.taskId);
    expect(appended?.seq).toBeGreaterThan(50);
    expect(catalog).toBeTruthy();
  });
});
