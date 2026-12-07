import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { TaskService } from "@prompt-preflight/core";
import type { TaskEventPayload } from "@prompt-preflight/core";
import { JsonlRepository } from "../src/repository";

let dir: string;
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

const FOLDER = "file:///ws";

/** Fixed, unique ids so titles are deterministic across tests. */
let counterValue = 0;
const counter = (): (() => string) => () => `t${++counterValue}`;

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

  it("deletes one task and its draft's records from every store", async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-tasks-"));
    const file = (name: string) => path.join(dir, name);
    const tasks = new JsonlRepository<TaskEventPayload>(file("tasks.jsonl"));
    const questions = new JsonlRepository<Record<string, unknown>>(file("questions.jsonl"));
    const reviews = new JsonlRepository<Record<string, unknown>>(file("reviews.jsonl"));
    const sends = new JsonlRepository<Record<string, unknown>>(file("sends.jsonl"));
    const service = new TaskService(tasks, {
      deleteStores: { questions, reviews, sends },
      ids: () => "t1",
      now: () => 1_000,
    });
    const task = await service.initialize(FOLDER, "d1", "Fix the login bug");
    await questions.append({ id: "q1", ts: "2026-01-01T00:00:00.000Z", draftId: "d1" });
    await questions.append({ id: "q2", ts: "2026-01-01T00:00:00.000Z", draftId: "d2" });
    await reviews.append({ id: "r1", ts: "2026-01-01T00:00:00.000Z", draftId: "d1" });
    await sends.append({ id: "s1", ts: "2026-01-01T00:00:00.000Z", draftId: "d1" });
    await service.delete(task.taskId);
    // The task and everything its draft id owns is gone.
    expect(await service.catalog(FOLDER)).toEqual([]);
    expect(await new JsonlRepository(file("questions.jsonl")).list().then(r => r.events.map(e => e.id))).toEqual(["q2"]);
    expect((await new JsonlRepository(file("reviews.jsonl")).list()).events).toHaveLength(0);
    expect((await new JsonlRepository(file("sends.jsonl")).list()).events).toHaveLength(0);
    // Deleting again changes nothing (idempotent).
    await service.delete(task.taskId);
    expect(await new JsonlRepository(file("questions.jsonl")).list().then(r => r.events.map(e => e.id))).toEqual(["q2"]);
  });

  it("aborts the delete when a store rewrite fails", async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-tasks-"));
    const file = (name: string) => path.join(dir, name);
    const service = new TaskService(new JsonlRepository<TaskEventPayload>(file("tasks.jsonl")), {
      deleteStores: {
        questions: new JsonlRepository(file("questions.jsonl")),
        reviews: new JsonlRepository(file("reviews.jsonl")),
        sends: new JsonlRepository(file("sends.jsonl")),
      },
    });
    const task = await service.initialize(FOLDER, "d1", "Fix the login bug");
    await fs.chmod(dir, 0o555);
    try {
      await expect(service.delete(task.taskId)).rejects.toThrow();
      // Nothing changed: the task stays visible and usable.
      expect((await service.catalog(FOLDER)).map(t => t.taskId)).toEqual([task.taskId]);
    } finally {
      await fs.chmod(dir, 0o755);
    }
  });

  it("a deleted duplicate title frees its number only until the next init, which counts the highest in use", async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "preflight-tasks-"));
    const at = (name: string) => path.join(dir, name);
    const stores = {
      questions: new JsonlRepository(at("questions.jsonl")),
      reviews: new JsonlRepository(at("reviews.jsonl")),
      sends: new JsonlRepository(at("sends.jsonl")),
    };
    const service = new TaskService(new JsonlRepository<TaskEventPayload>(at("tasks.jsonl")), { ids: counter(), deleteStores: stores });
    const first = await service.initialize(FOLDER, "d1", "Fix the login bug");
    const second = await service.initialize(FOLDER, "d2", "Fix the login bug");
    const third = await service.initialize(FOLDER, "d3", "Fix the login bug");
    expect([first.title, second.title, third.title]).toEqual(["Fix the login b", "Fix the login b#2", "Fix the login b#3"]);
    await service.delete(second.taskId);
    const fourth = await service.initialize(FOLDER, "d4", "Fix the login bug");
    expect(fourth.title).toBe("Fix the login b#4");
  });
});
