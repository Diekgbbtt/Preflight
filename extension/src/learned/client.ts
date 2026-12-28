// Extension-host client for the local learned-tier worker. Spawns the worker
// lazily on the first analysis and disposes it with the extension lifecycle.
import { Worker } from "node:worker_threads";
import type { LearnedEngineStats } from "@prompt-preflight/core";
import type { LearnedQuickMap } from "./types";

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

export interface LearnedTierClientOptions {
  assetDir: string;
  workerPath: string;
}

/** Client-owned lifecycle around the self-contained local embedding + 49-head worker. */
export class LearnedTierClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();
  private disposed = false;

  constructor(private readonly options: LearnedTierClientOptions) {}

  private spawn(): Worker {
    const worker = new Worker(this.options.workerPath, {
      workerData: { assetDir: this.options.assetDir },
      // Under F5 the host runs with --inspect-brk; an inherited flag makes the worker wait for a debugger that never comes.
      execArgv: [],
    });
    worker.on("message", (message: { id: number; ok: boolean; map?: unknown; stats?: unknown; error?: string }) => {
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      if (message.ok) request.resolve(message.map !== undefined ? message.map : message.stats);
      else request.reject(new Error(message.error ?? "learned-tier worker failed"));
    });
    worker.on("error", (error) => {
      for (const request of this.pending.values()) request.reject(error instanceof Error ? error : new Error(String(error)));
      this.pending.clear();
      if (this.worker === worker) this.worker = null;
    });
    worker.on("exit", (code) => {
      if (this.worker === worker) this.worker = null;
      if (code === 0) return;
      const error = new Error(`learned-tier worker exited with code ${code}`);
      for (const request of this.pending.values()) request.reject(error);
      this.pending.clear();
    });
    return worker;
  }

  private getWorker(): Worker {
    if (this.disposed) throw new Error("learned-tier client disposed");
    if (!this.worker) this.worker = this.spawn();
    return this.worker;
  }

  private request<T>(payload: Record<string, unknown>): Promise<T> {
    const worker = this.getWorker();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      try {
        worker.postMessage({ id, ...payload });
      } catch (error) {
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  analyzeDraft(text: string): Promise<LearnedQuickMap> {
    if (typeof text !== "string") throw new Error("analyzeDraft needs text");
    return this.request<LearnedQuickMap>({ type: "analyze", text });
  }

  stats(): Promise<LearnedEngineStats | null> {
    if (this.disposed) return Promise.resolve(null);
    if (!this.worker) return Promise.resolve(null);
    return this.request<LearnedEngineStats | null>({ type: "stats" });
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    const worker = this.worker;
    this.worker = null;
    if (!worker) return;
    try {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => resolve(), 1000);
        timer.unref();
        const done = (): void => {
          clearTimeout(timer);
          resolve();
        };
        worker.once("exit", done);
        worker.postMessage({ id: this.nextId++, type: "dispose" });
      });
      await worker.terminate();
    } catch {
      await worker.terminate().catch(() => undefined);
    }
    for (const request of this.pending.values()) request.reject(new Error("learned-tier client disposed"));
    this.pending.clear();
  }
}
