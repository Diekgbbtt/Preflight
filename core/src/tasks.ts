/**
 * The task container (#92, #101): one enhancement session a user controls.
 * A task is a first-class aggregate with its own id. The draft and its
 * deep-feedback session (reviews, questions, sends keyed by the draft id)
 * are child constructs whose lifecycle starts and ends within the task.
 *
 * Pure: no Node or VS Code APIs. Events persist through the repository port;
 * the composition root wires the JSONL store. The envelope id is the task id;
 * one task lifecycle produces several events ordered by sequence.
 */
import { randomUUID } from "node:crypto";
import type { Event, EventInput, IdGenerator, ListResult, Repository } from "./repository";

/** The title takes at most this many characters of the opening draft. */
export const TASK_TITLE_CHARS = 15;

/** The draft snapshot debounce, shared with the retired draft service's cadence. */
export const TASK_DRAFT_DEBOUNCE_MS = 300;

/** One task lifecycle event. The envelope id is the task id. */
export type TaskEventPayload =
  | { kind: "started"; title: string; folderUri: string; draftId: string }
  | { kind: "draft-updated"; draftId: string; text: string }
  | { kind: "improved-prompt"; draftId: string; text: string };

/** The folded state of one task: what the panel resumes and works in. */
export interface TaskState {
  taskId: string;
  title: string;
  folderUri: string;
  draftId: string;
  text: string;
  /** The latest recorded rewrite, if any. */
  improved?: string;
  /** Timestamp of the task's latest event (epoch ms). */
  updatedAt: number;
  /** Highest store sequence of the task's events; the newest-activity order. */
  seq: number;
}

/** One catalog row. */
export interface TaskSummary {
  taskId: string;
  title: string;
  draftId: string;
  updatedAt: number;
}

/** The store port the service needs. The JSONL repository implements it. */
export type TaskEventStore = Pick<Repository<TaskEventPayload>, "append" | "list">;

export interface TaskServiceOptions {
  debounceMs?: number;
  now?: () => number;
  ids?: IdGenerator;
}

/**
 * The opening draft's title: the first characters of the draft, with
 * newlines and tabs collapsed to single spaces, then trimmed.
 */
export function taskTitle(text: string): string {
  return text.replace(/[\t\n\r]+/g, " ").slice(0, TASK_TITLE_CHARS).trim();
}

/**
 * Folds one task's events, in sequence order, into its state. Events without
 * a `started` event cannot form a task and are ignored.
 */
export function foldTask(events: Array<Event<TaskEventPayload>>): TaskState | null {
  const start = events.find(e => e.kind === "started");
  if (!start) return null;
  const state: TaskState = {
    taskId: start.id,
    title: start.title,
    folderUri: start.folderUri,
    draftId: start.draftId,
    text: "",
    updatedAt: Date.parse(start.ts),
    seq: start.seq,
  };
  for (const e of events) {
    if (e.seq > state.seq) state.seq = e.seq;
    if (e.kind === "draft-updated") {
      state.text = e.text;
      state.updatedAt = Date.parse(e.ts);
    } else if (e.kind === "improved-prompt") {
      state.improved = e.text;
      state.updatedAt = Date.parse(e.ts);
    }
  }
  return state;
}

export class TaskService {
  private readonly debounceMs: number;
  private readonly now: () => number;
  private readonly ids: IdGenerator;
  private queue: Promise<unknown> = Promise.resolve();
  private timer?: ReturnType<typeof setTimeout>;
  private pending?: { taskId: string; draftId: string; text: string };
  private saved?: { taskId: string; text: string };

  constructor(private readonly store: TaskEventStore, options?: TaskServiceOptions) {
    this.debounceMs = options?.debounceMs ?? TASK_DRAFT_DEBOUNCE_MS;
    this.now = options?.now ?? Date.now;
    this.ids = options?.ids ?? randomUUID;
  }

  private enqueue<R>(fn: () => Promise<R>): Promise<R> {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async events(): Promise<Array<Event<TaskEventPayload>>> {
    const { events } = await this.store.list();
    return events as Array<Event<TaskEventPayload>>;
  }

  /** All folded tasks of one folder. Unknown payload shapes are ignored. */
  private async foldAll(): Promise<TaskState[]> {
    const groups = new Map<string, Array<Event<TaskEventPayload>>>();
    for (const event of await this.events()) {
      const list = groups.get(event.id) ?? [];
      list.push(event);
      groups.set(event.id, list);
    }
    return [...groups.values()].map(foldTask).filter((t): t is TaskState => t !== null);
  }

  /**
   * Initializes the task for a draft, or returns the task that already holds
   * it. The title is the opening draft's, deduplicated per workspace.
   */
  async initialize(folderUri: string, draftId: string, text: string): Promise<TaskState> {
    return this.enqueue(async () => {
      const existing = (await this.foldAll()).find(t => t.draftId === draftId);
      if (existing) return existing;
      const title = await this.dedupTitle(folderUri, taskTitle(text));
      const taskId = this.ids();
      const ts = new Date(this.now()).toISOString();
      const started: EventInput<TaskEventPayload> = { id: taskId, ts, kind: "started", title, folderUri, draftId };
      const draft: EventInput<TaskEventPayload> = { id: taskId, ts, kind: "draft-updated", draftId, text };
      await this.store.append(started);
      const storedDraft = await this.store.append(draft);
      this.saved = { taskId, text };
      return { taskId, title, folderUri, draftId, text, updatedAt: Date.parse(ts), seq: storedDraft.seq };
    });
  }

  /** Appends `#n` when the base title is taken; n is the highest in use plus one. */
  private async dedupTitle(folderUri: string, base: string): Promise<string> {
    const titles = (await this.foldAll()).filter(t => t.folderUri === folderUri).map(t => t.title);
    if (!titles.includes(base)) return base;
    let highest = 1;
    for (const title of titles) {
      const match = title === base ? null : title.startsWith(`${base}#`) && title.slice(base.length + 1).match(/^\d+$/);
      if (match) highest = Math.max(highest, Number(match[0]));
    }
    return `${base}#${highest + 1}`;
  }

  /** The workspace's tasks for the catalog, newest activity (store order) first. */
  async catalog(folderUri: string): Promise<TaskSummary[]> {
    return this.enqueue(async () =>
      (await this.foldAll())
        .filter(t => t.folderUri === folderUri)
        .sort((a, b) => b.seq - a.seq || b.updatedAt - a.updatedAt)
        .map(({ taskId, title, draftId, updatedAt }) => ({ taskId, title, draftId, updatedAt })),
    );
  }

  /** Debounced draft snapshot; the latest save of a task wins. */
  saveDraft(taskId: string, draftId: string, text: string): void {
    this.pending = { taskId, draftId, text };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.debounceMs);
  }

  /** Writes the pending draft snapshot, if any; always drains the queue first. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const next = this.pending;
    this.pending = undefined;
    await this.enqueue(async () => {
      if (!next) return;
      if (this.saved?.taskId === next.taskId && this.saved.text === next.text) return;
      await this.store.append({ id: next.taskId, ts: new Date(this.now()).toISOString(), kind: "draft-updated", draftId: next.draftId, text: next.text });
      this.saved = { taskId: next.taskId, text: next.text };
    });
  }

  /** Records a produced rewrite for the task. */
  async recordImprovedPrompt(taskId: string, draftId: string, text: string): Promise<void> {
    await this.enqueue(async () => {
      await this.store.append({ id: taskId, ts: new Date(this.now()).toISOString(), kind: "improved-prompt", draftId, text });
    });
  }

  /** One task's folded state, or null when the id is unknown. */
  async load(taskId: string): Promise<TaskState | null> {
    return this.enqueue(async () => (await this.foldAll()).find(t => t.taskId === taskId) ?? null);
  }
}

/** Re-exported so the composition root and tests share one import surface. */
export type { Event, ListResult };
