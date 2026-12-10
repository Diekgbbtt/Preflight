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
import type { ClearResult, Event, EventInput, IdGenerator, ListResult, Repository } from "./repository";

/** The title takes at most this many characters of the opening draft. */
export const TASK_TITLE_CHARS = 15;

/** A manually renamed key is capped at this many characters. */
export const TASK_TITLE_MAX_CHARS = 80;

/** The draft snapshot debounce, shared with the retired draft service's cadence. */
export const TASK_DRAFT_DEBOUNCE_MS = 300;

/** One task lifecycle event. The envelope id is the task id. */
export type TaskEventPayload =
  | { kind: "started"; title: string; folderUri: string; draftId: string }
  | { kind: "draft-updated"; draftId: string; text: string }
  | { kind: "improved-prompt"; draftId: string; text: string }
  | { kind: "renamed"; title: string };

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
  /**
   * Highest store sequence of the task's non-rename events: the catalog's
   * newest-activity order. A rename never reorders the catalog (#92).
   */
  orderSeq: number;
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

/** The task store as a delete needs it: the JSONL repository implements this. */
export interface RetainableTaskStore extends TaskEventStore {
  retain(predicate: (event: Event<TaskEventPayload>) => boolean): Promise<ClearResult>;
}

/** One store a delete rewrites: the JSONL repository implements it for its payload. */
export interface RewritableStore {
  list(): Promise<ListResult<unknown>>;
  retain(predicate: (event: Event<unknown>) => boolean): Promise<ClearResult>;
}

/** The child stores a delete rewrites: the JSONL repository implements each for its payload. */
export interface TaskDeleteStores {
  questions: RewritableStore;
  reviews: RewritableStore;
  sends: RewritableStore;
}

export interface TaskServiceOptions {
  debounceMs?: number;
  now?: () => number;
  ids?: IdGenerator;
  /** Absent: deleting a task is unavailable. Present: a delete rewrites every store. */
  deleteStores?: TaskDeleteStores;
}

/**
 * The folder key the task store compares by: the folder URI or file path
 * fully lowercased. macOS and Windows resolve paths case-insensitively, so
 * one folder can open under different casings; the store treats them as one.
 * New rows store this key; comparisons use it on both sides, so rows written
 * before the normalization keep working.
 */
export function taskFolderKey(folderUri: string): string {
  return folderUri.toLowerCase();
}

/** Two folders are the same workspace when their keys match. */
const sameFolder = (a: string, b: string): boolean => taskFolderKey(a) === taskFolderKey(b);

/**
 * The opening draft's title: the first characters of the draft, with
 * newlines and tabs collapsed to single spaces, then trimmed. A draft that
 * reaches the limit is cut after its last whole word and ends with "…", so the
 * title never stops mid-word; it stays within TASK_TITLE_CHARS.
 */
export function taskTitle(text: string): string {
  const flat = text.replace(/[\t\n\r]+/g, " ").trim();
  if (flat.length < TASK_TITLE_CHARS) return flat;
  const head = flat.slice(0, TASK_TITLE_CHARS - 1);
  const space = head.lastIndexOf(" ");
  return `${(space > 0 ? head.slice(0, space) : head).trimEnd()}…`;
}

/**
 * Folds one task's events, in sequence order, into its state. Events without
 * a `started` event cannot form a task and are ignored. A rename changes the
 * key but never the ordering sequence.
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
    orderSeq: start.seq,
  };
  for (const e of events) {
    if (e.kind !== "renamed" && e.seq > state.orderSeq) state.orderSeq = e.seq;
    if (e.kind === "draft-updated") {
      state.text = e.text;
      state.updatedAt = Date.parse(e.ts);
    } else if (e.kind === "improved-prompt") {
      state.improved = e.text;
      state.updatedAt = Date.parse(e.ts);
    } else if (e.kind === "renamed") {
      state.title = e.title;
      state.updatedAt = Date.parse(e.ts);
    }
  }
  return state;
}

/**
 * Appends `#n` when the base title is taken among `titles`; n is the highest
 * in use plus one. Used by initialization and by a manual rename alike.
 */
function dedupTitleAgainst(titles: string[], base: string): string {
  if (!titles.includes(base)) return base;
  let highest = 1;
  for (const title of titles) {
    const match = title.startsWith(`${base}#`) && title.slice(base.length + 1).match(/^\d+$/);
    if (match) highest = Math.max(highest, Number(match[0]));
  }
  return `${base}#${highest + 1}`;
}

export class TaskService {
  private readonly debounceMs: number;
  private readonly now: () => number;
  private readonly ids: IdGenerator;
  private readonly deleteStores?: TaskDeleteStores;
  /** Present only when the store supports the retain rewrite; a delete needs it. */
  private readonly retain?: RetainableTaskStore["retain"];
  private queue: Promise<unknown> = Promise.resolve();
  private timer?: ReturnType<typeof setTimeout>;
  private pending?: { taskId: string; draftId: string; text: string };
  private saved?: { taskId: string; text: string };

  constructor(private readonly store: TaskEventStore, options?: TaskServiceOptions) {
    this.debounceMs = options?.debounceMs ?? TASK_DRAFT_DEBOUNCE_MS;
    this.now = options?.now ?? Date.now;
    this.ids = options?.ids ?? randomUUID;
    this.deleteStores = options?.deleteStores;
    const candidate = (store as { retain?: RetainableTaskStore["retain"] }).retain;
    if (typeof candidate === "function") this.retain = candidate.bind(store);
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
      const folder = taskFolderKey(folderUri);
      const folderTitles = (await this.foldAll()).filter(t => sameFolder(t.folderUri, folder)).map(t => t.title);
      const title = dedupTitleAgainst(folderTitles, taskTitle(text));
      const taskId = this.ids();
      const ts = new Date(this.now()).toISOString();
      const started: EventInput<TaskEventPayload> = { id: taskId, ts, kind: "started", title, folderUri: folder, draftId };
      const draft: EventInput<TaskEventPayload> = { id: taskId, ts, kind: "draft-updated", draftId, text };
      await this.store.append(started);
      const storedDraft = await this.store.append(draft);
      this.saved = { taskId, text };
      return { taskId, title, folderUri: folder, draftId, text, updatedAt: Date.parse(ts), orderSeq: storedDraft.seq };
    });
  }

  /**
   * Renames a task in place: the displayed key changes, the task's identity
   * never does. The new key is trimmed and capped at 80 characters; an empty
   * or unchanged key keeps the current one; a taken key gains the next #n.
   * A rename never reorders the catalog.
   */
  async rename(taskId: string, title: string): Promise<TaskState | null> {
    return this.enqueue(async () => {
      const all = await this.foldAll();
      const state = all.find(t => t.taskId === taskId);
      if (!state) return null;
      const trimmed = title.trim().slice(0, TASK_TITLE_MAX_CHARS);
      if (!trimmed || trimmed === state.title) return state;
      const otherTitles = all.filter(t => sameFolder(t.folderUri, state.folderUri) && t.taskId !== taskId).map(t => t.title);
      const finalTitle = dedupTitleAgainst(otherTitles, trimmed);
      const ts = new Date(this.now()).toISOString();
      await this.store.append({ id: taskId, ts, kind: "renamed", title: finalTitle });
      return { ...state, title: finalTitle, updatedAt: Date.parse(ts) };
    });
  }

  /** The workspace's tasks for the catalog, newest non-rename activity first. */
  async catalog(folderUri: string): Promise<TaskSummary[]> {
    return this.enqueue(async () =>
      (await this.foldAll())
        .filter(t => sameFolder(t.folderUri, folderUri))
        .sort((a, b) => b.orderSeq - a.orderSeq)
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

  /**
   * Deletes one task atomically: the task's events leave the task store and
   * the records of its draft id leave the question, review and send stores.
   * Each store is rewritten through a temporary file plus rename, children
   * first, task store last; a failed rewrite aborts with that file unchanged,
   * and a retry completes the delete. The study log is never touched.
   */
  async delete(taskId: string): Promise<void> {
    const stores = this.deleteStores;
    if (!stores || !this.retain) throw new Error("the task delete needs the rewrite stores");
    const retainTask = this.retain;
    await this.enqueue(async () => {
      const state = (await this.foldAll()).find(t => t.taskId === taskId);
      if (!state) return;
      const drop = (event: Event<unknown>): boolean => (event as { draftId?: unknown }).draftId !== state.draftId;
      for (const store of [stores.questions, stores.reviews, stores.sends]) {
        await store.retain(drop);
      }
      await retainTask((event: Event<TaskEventPayload>) => event.id !== taskId);
    });
  }
}

/** Re-exported so the composition root and tests share one import surface. */
export type { Event, ListResult };
