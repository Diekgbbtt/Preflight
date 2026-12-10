import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Event, EventInput, ListResult } from "../src/repository";
import { foldTask, taskTitle, type TaskEventPayload } from "../src/tasks";
import { TaskService } from "../src/tasks";

const FOLDER = "file:///ws";

/** In-memory stand-in for the repository port, with the same append/list contract. */
class FakeTaskStore {
  #events: Array<Event<TaskEventPayload>> = [];
  #seq = 0;
  async append(event: EventInput<TaskEventPayload>): Promise<Event<TaskEventPayload>> {
    const stored = { ...event, seq: ++this.#seq, schemaVersion: 1 } as Event<TaskEventPayload>;
    this.#events.push(stored);
    return stored;
  }
  async list(): Promise<ListResult<TaskEventPayload>> {
    return { events: [...this.#events], skipped: 0 };
  }
}

let n = 0;
const ids = () => `task-${++n}`;

afterEach(async () => {
  n = 0;
});

describe("task service", () => {
  it("initializes a task when the draft reaches 15 characters", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const task = await service.initialize(FOLDER, "draft-1", "Fix the login b");
    expect(task).toMatchObject({ taskId: "task-1", title: "Fix the login…", draftId: "draft-1", folderUri: FOLDER, text: "Fix the login b" });
    const { events } = await store.list();
    expect(events.map(e => [e.id, e.kind])).toEqual([["task-1", "started"], ["task-1", "draft-updated"]]);
    expect(events[0]).toMatchObject({ title: "Fix the login…", folderUri: FOLDER, draftId: "draft-1", ts: new Date(1_000).toISOString() });
    expect(events[1]).toMatchObject({ draftId: "draft-1", text: "Fix the login b" });
  });

  it("folds the catalog to the latest event per task, newest first", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    await service.initialize(FOLDER, "draft-2", "Add greet to src/greet");
    await service.initialize("file:///other", "draft-3", "Other work here");
    // Later activity on the older task, recorded by the same store.
    await store.append({ id: "task-1", ts: new Date(2_000).toISOString(), kind: "improved-prompt", draftId: "draft-1", text: "Improve it" });
    const rows = await service.catalog(FOLDER);
    expect(rows.map(r => [r.taskId, r.title])).toEqual([["task-1", "Fix the login…"], ["task-2", "Add greet to…"]]);
    expect(rows[0].updatedAt).toBe(2_000);
    expect(rows[1].updatedAt).toBe(1_000);
  });

  it("folds the draft text to the latest debounced save", async () => {
    vi.useFakeTimers();
    try {
      const store = new FakeTaskStore();
      const service = new TaskService(store, { ids, now: () => Date.now() });
      const task = await service.initialize(FOLDER, "draft-1", "Fix the login b");
      service.saveDraft(task.taskId, "draft-1", "Fix the admin login");
      await vi.advanceTimersByTimeAsync(300);
      service.saveDraft(task.taskId, "draft-1", "Fix the admin login page");
      await vi.advanceTimersByTimeAsync(300);
      service.saveDraft(task.taskId, "draft-1", "");
      await vi.advanceTimersByTimeAsync(300);
      // A repeated identical save stays silent.
      service.saveDraft(task.taskId, "draft-1", "");
      await vi.advanceTimersByTimeAsync(300);
      const { events } = await store.list();
      expect(events.filter(e => e.kind === "draft-updated")).toHaveLength(4);
      expect(foldTask(events.filter(e => e.id === task.taskId))?.text).toBe("");
    } finally { vi.useRealTimers(); }
  });

  it("records improved prompts and folds the latest one", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 5_000 });
    const task = await service.initialize(FOLDER, "draft-1", "Fix the login b");
    await service.recordImprovedPrompt(task.taskId, "draft-1", "Fix the login bug so that [page]");
    await service.recordImprovedPrompt(task.taskId, "draft-1", "Fix the admin login so that [redirect]");
    const { events } = await store.list();
    expect(events.filter(e => e.kind === "improved-prompt")).toHaveLength(2);
    expect(foldTask(events.filter(e => e.id === task.taskId))?.improved).toBe("Fix the admin login so that [redirect]");
  });

  it("titles a shorter draft with its whole text when a send or review initializes", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const task = await service.initialize(FOLDER, "draft-1", "Fix login");
    expect(task.title).toBe("Fix login");
  });

  it("collapses control characters and trims the title", () => {
    expect(taskTitle("\nFix\tthe\nlogin ")).toBe("Fix the login");
    expect(taskTitle("Fix the login bug here now ok").length).toBeLessThanOrEqual(15);
    expect(taskTitle("Fix the login bug here now ok")).toBe("Fix the login…");
    expect(taskTitle("Make the greeting nicer")).toBe("Make the…");
    expect(taskTitle("Supercalifragilistic")).toBe("Supercalifragi…");
    expect(taskTitle("Fix the login")).toBe("Fix the login");
  });

  it("deduplicates titles monotonically per workspace", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const first = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    const second = await service.initialize(FOLDER, "draft-2", "Fix the login bug");
    const third = await service.initialize(FOLDER, "draft-3", "Fix the login bug");
    expect([first.title, second.title, third.title]).toEqual(["Fix the login…", "Fix the login…#2", "Fix the login…#3"]);
    // Another workspace counts separately.
    const other = await service.initialize("file:///other", "draft-4", "Fix the login bug");
    expect(other.title).toBe("Fix the login…");
  });

  it("orders tied timestamps by store order, newest write first", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    await service.initialize(FOLDER, "draft-2", "Add greet to src/greet");
    // Both tasks share the same timestamp; the later-written task is newer.
    const rows = await service.catalog(FOLDER);
    expect(rows.map(r => r.draftId)).toEqual(["draft-2", "draft-1"]);
  });

  it("renames a task in place and never reorders the catalog", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const older = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    await service.initialize(FOLDER, "draft-2", "Add greet to src/greet");
    const renamed = await service.rename(older.taskId, "Auth login work");
    expect(renamed?.title).toBe("Auth login work");
    expect(renamed?.taskId).toBe(older.taskId);
    const { events } = await store.list();
    const renameEvents = events.filter(e => e.kind === "renamed");
    expect(renameEvents).toHaveLength(1);
    expect(renameEvents[0]).toMatchObject({ id: older.taskId, title: "Auth login work" });
    // The rename is newer activity, but the catalog order is untouched.
    const rows = await service.catalog(FOLDER);
    expect(rows.map(r => r.draftId)).toEqual(["draft-2", "draft-1"]);
    expect(rows[1].title).toBe("Auth login work");
  });

  it("renaming onto a taken title gains the next #n, empty keeps, and the cap is 80", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const first = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    const second = await service.initialize(FOLDER, "draft-2", "Add greet to src/greet");
    const taken = await service.rename(second.taskId, "Fix the login…");
    expect(taken?.title).toBe("Fix the login…#2");
    expect((await service.rename(second.taskId, "   "))?.title).toBe(taken?.title);
    const { events } = await store.list();
    expect(events.filter(e => e.kind === "renamed")).toHaveLength(1);
    const long = await service.rename(second.taskId, "x".repeat(100));
    expect(long?.title).toBe("x".repeat(80));
    // The task's own current title applies as typed.
    const same = await service.rename(first.taskId, first.title);
    expect(same?.title).toBe(first.title);
    expect(await service.rename("unknown", "Whatever")).toBeNull();
  });

  it("stores the folder key fully lowercased and matches lookups case-insensitively", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const task = await service.initialize("FILE:///Users/X/Proj", "draft-1", "Improve the greeting");
    // The stored key is the folder path fully lowercased.
    expect(task.folderUri).toBe("file:///users/x/proj");
    const { events } = await store.list();
    expect(events[0]).toMatchObject({ folderUri: "file:///users/x/proj" });
    // The same folder opened under any casing lists the task.
    for (const folder of ["file:///users/x/proj", "FILE:///USERS/X/PROJ", "file:///Users/X/Proj"]) {
      expect((await service.catalog(folder)).map(r => r.draftId)).toEqual(["draft-1"]);
    }
    // Title dedup groups the same folder across casings.
    const second = await service.initialize("File:///Users/x/proj", "draft-2", "Improve the greeting");
    expect(second.title).toBe("Improve the…#2");
    // A rename dedups against the other casing's titles too: the first task
    // holds the base title, so the rename keeps the "#2" instead of colliding.
    expect((await service.rename(second.taskId, "Improve the…"))?.title).toBe("Improve the…#2");
  });

  it("matches folders case-insensitively even for keys stored with mixed case", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    // A task written before the normalization keeps its mixed-case key.
    await store.append({ id: "task-9", ts: new Date(1_000).toISOString(), kind: "started", title: "Fix the login…", folderUri: "file:///Users/X/Proj", draftId: "draft-9" } as EventInput<TaskEventPayload>);
    // The mixed-case row still answers a lowercased query.
    expect((await service.catalog("file:///users/x/proj")).map(r => r.taskId)).toEqual(["task-9"]);
    // Initializing the same folder under another casing dedups against it,
    // and stores the new row lowercased.
    const second = await service.initialize("file:///USERS/x/proj", "draft-2", "Fix the login b");
    expect(second.title).toBe("Fix the login…#2");
    const { events } = await store.list();
    expect(events.filter(e => e.kind === "started").at(-1)).toMatchObject({ folderUri: "file:///users/x/proj", draftId: "draft-2" });
    expect((await service.catalog("FILE:///USERS/X/PROJ")).map(r => r.draftId)).toEqual(["draft-2", "draft-9"]);
  });

  it("returns an empty catalog for an empty or foreign store", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    expect(await service.catalog(FOLDER)).toEqual([]);
    await service.initialize("file:///other", "draft-1", "Other work here");
    expect(await service.catalog(FOLDER)).toEqual([]);
  });

  it("initializing twice for one draft yields one task", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const first = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    const second = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    expect(second.taskId).toBe(first.taskId);
    const { events } = await store.list();
    expect(events.filter(e => e.kind === "started")).toHaveLength(1);
  });

  it("loads one task's folded state by id", async () => {
    const store = new FakeTaskStore();
    const service = new TaskService(store, { ids, now: () => 1_000 });
    const task = await service.initialize(FOLDER, "draft-1", "Fix the login bug");
    await service.recordImprovedPrompt(task.taskId, "draft-1", "Fix the login bug so that [page]");
    const loaded = await service.load(task.taskId);
    expect(loaded).toMatchObject({ taskId: task.taskId, title: "Fix the login…", text: "Fix the login bug", improved: "Fix the login bug so that [page]" });
    expect(await service.load("unknown")).toBeNull();
  });
});
