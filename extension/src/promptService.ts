/**
 * Draft lifecycle (#43): load, save on change (debounced), restore after a
 * reload, clear. Stores snapshots in `drafts.jsonl` through #35's repository,
 * using the lane-1 shape `{ id: draftId, ts, text, folderUri }`. No `vscode` import.
 *
 * The repository is append-only, so each save adds a snapshot and the latest
 * one for the folder wins. An empty `text` marks the draft as cleared.
 * Storage is global, so every read filters by `folderUri`.
 */
import type { ClearResult, Repository } from "@prompt-preflight/core";

export interface DraftRecord {
  text: string;
  folderUri: string;
}

export interface RestoredDraft {
  draftId: string;
  text: string;
}

export type DraftRepository = Pick<Repository<DraftRecord>, "append" | "list"> & { clear(): Promise<ClearResult> };

export interface PromptServiceOptions {
  /** Workspace folder the drafts belong to. Empty when no folder is open. */
  folderUri: string;
  debounceMs?: number;
  now?: () => number;
  /** Reports a storage failure. Never receives draft text. */
  onError?: (operation: "load" | "save" | "clear") => void;
}

export const DRAFT_SAVE_DEBOUNCE_MS = 300;

export class PromptService {
  private timer?: ReturnType<typeof setTimeout>;
  private pending?: RestoredDraft;
  /** Last snapshot written or read, to skip saving the same thing twice. */
  private saved?: RestoredDraft;
  private readonly debounceMs: number;
  private readonly now: () => number;

  constructor(private readonly repo: DraftRepository, private readonly options: PromptServiceOptions) {
    this.debounceMs = options.debounceMs ?? DRAFT_SAVE_DEBOUNCE_MS;
    this.now = options.now ?? Date.now;
  }

  /** The latest draft for this folder, or null if there is none or it was cleared. */
  async load(): Promise<RestoredDraft | null> {
    try {
      const { events } = await this.repo.list();
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if (e.folderUri !== this.options.folderUri || typeof e.text !== "string") continue;
        this.saved ??= { draftId: e.id, text: e.text };
        return e.text ? { draftId: e.id, text: e.text } : null;
      }
      return null;
    } catch {
      this.options.onError?.("load");
      return null;
    }
  }

  /** Saves after the draft has been quiet for the debounce time. */
  change(draftId: string, text: string): void {
    this.pending = { draftId, text };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.debounceMs);
  }

  /** Saves now, replacing any pending save. */
  async saveNow(draftId: string, text: string): Promise<void> {
    this.pending = { draftId, text };
    await this.flush();
  }

  /** Writes the pending save, if any. Call before shutdown. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    const next = this.pending;
    this.pending = undefined;
    if (!next || this.isSaved(next)) return;
    const previous = this.saved;
    this.saved = next;
    try {
      await this.repo.append({ id: next.draftId, ts: new Date(this.now()).toISOString(), text: next.text, folderUri: this.options.folderUri });
    } catch {
      if (this.saved === next) this.saved = previous;
      this.options.onError?.("save");
    }
  }

  /** Deletes every stored draft (Clear History). The panel keeps its current text. */
  async clearHistory(): Promise<ClearResult> {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.pending = undefined;
    this.saved = undefined;
    try {
      return await this.repo.clear();
    } catch (error) {
      this.options.onError?.("clear");
      throw error;
    }
  }

  dispose(): Promise<void> {
    return this.flush();
  }

  private isSaved(d: RestoredDraft): boolean {
    const s = this.saved;
    if (!s) return !d.text; // nothing stored yet: an empty draft needs no record
    if (!d.text && !s.text) return true; // already cleared, whichever draft id
    return s.draftId === d.draftId && s.text === d.text;
  }
}
