import { randomUUID } from "node:crypto";
import type { Repository } from "@prompt-preflight/core";

export interface DraftRecord {
  workspaceKey: string;
  text: string;
  sendId: string;
}

export interface ActiveDraft {
  id: string;
  sendId: string;
  text: string;
}

function newDraft(text = ""): ActiveDraft {
  return { id: randomUUID(), sendId: randomUUID(), text };
}

/** Owns the working draft and its workspace-scoped append-only snapshots. */
export class PromptService {
  private current = newDraft();
  private loadPromise?: Promise<ActiveDraft>;
  private changed = false;
  private pending?: ActiveDraft;
  private timer?: ReturnType<typeof setTimeout>;
  private writes = Promise.resolve();

  constructor(
    private readonly repository: Repository<DraftRecord>,
    private readonly workspaceKey: string,
    private readonly logFailure: () => void,
  ) {}

  get draft(): Readonly<ActiveDraft> { return this.current; }

  load(legacyText?: string): Promise<ActiveDraft> {
    this.loadPromise ??= this.restore(legacyText);
    return this.loadPromise;
  }

  private async restore(legacyText?: string): Promise<ActiveDraft> {
    try {
      const { events, skipped } = await this.repository.list();
      if (skipped) console.warn("Preflight skipped invalid stored draft records", skipped);
      if (!this.changed) {
        const latest = [...events].reverse().find(event => event.workspaceKey === this.workspaceKey &&
          typeof event.text === "string" && typeof event.sendId === "string");
        if (latest) this.current = { id: latest.id, sendId: latest.sendId, text: latest.text };
        else if (legacyText) this.edit(legacyText);
      }
    } catch {
      this.logFailure();
      if (!this.changed && legacyText) this.edit(legacyText);
    }
    return this.current;
  }

  edit(text: string): void {
    this.changed = true;
    if (text === this.current.text) return;
    this.current = { ...this.current, text };
    this.pending = this.current;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 300);
  }

  /** Start a new draft after send. Preserve any text typed during the handoff. */
  clear(text = ""): Promise<void> {
    this.changed = true;
    this.current = newDraft(text);
    this.pending = this.current;
    return this.flush();
  }

  /** Cancel pending saves before the repository's Clear History command. */
  async discard(): Promise<void> {
    this.changed = true;
    this.current = newDraft();
    this.pending = undefined;
    clearTimeout(this.timer);
    await this.writes;
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    const draft = this.pending;
    this.pending = undefined;
    if (draft) {
      this.writes = this.writes.then(async () => {
        await this.repository.append({ ...draft, workspaceKey: this.workspaceKey, ts: new Date().toISOString() });
      }).catch(() => {
        this.logFailure();
        if (this.current === draft && !this.pending) this.pending = draft;
      });
    }
    return this.writes;
  }
}
