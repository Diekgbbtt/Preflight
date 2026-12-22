// Throwaway pure trigger state machine: minimum word delta + fixed delay.
// No timers inside; callers feed edit/wait events with a clock value.
import { promptHash } from "./draft-map.mjs";

export const DEFAULT_TRIGGER_POLICY = {
  delayMs: 800,
  minWordDelta: 3,
  minInitialWords: 4,
};

export function wordCount(text) {
  return String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
}

export function createTriggerState(policy = {}) {
  return {
    policy: { ...DEFAULT_TRIGGER_POLICY, ...policy },
    currentText: "",
    currentHash: promptHash(""),
    currentWords: 0,
    delivered: null,
    lastCompleted: null,
    pending: null,
    running: null,
    disposed: false,
    runCounter: 0,
    counters: {
      edits: 0,
      scheduled: 0,
      cancelledPending: 0,
      runs: 0,
      completed: 0,
      staleDiscards: 0,
      staleEditsAfterDelivered: 0,
    },
  };
}

export function isFresh(state) {
  return !!state.delivered && state.delivered.promptHash === state.currentHash && !state.disposed;
}

/**
 * Pure step. Returns the next state and at most one effect:
 * { type: "startRun", runId, promptHash, text } or null.
 */
export function stepTrigger(state, event) {
  if (state.disposed && event.type !== "dispose") return { state, effect: null };
  const now = typeof event.now === "number" ? event.now : 0;
  switch (event.type) {
    case "edit": {
      const text = String(event.text ?? "");
      const hash = promptHash(text);
      const words = wordCount(text);
      const counters = { ...state.counters, edits: state.counters.edits + 1 };
      let pending = state.pending;
      const base = state.lastCompleted;
      const baseWords = base ? base.words : 0;
      const delta = base ? Math.abs(words - baseWords) : words;
      const wants = text.trim() && (base ? delta >= state.policy.minWordDelta : words >= state.policy.minInitialWords);
      if (!wants) {
        if (pending) counters.cancelledPending++;
        pending = null;
      } else {
        pending = {
          text,
          promptHash: hash,
          words,
          dueAt: now + state.policy.delayMs,
        };
        counters.scheduled++;
      }
      const next = {
        ...state,
        currentText: text,
        currentHash: hash,
        currentWords: words,
        pending,
        counters,
      };
      if (state.delivered && state.delivered.promptHash !== hash) {
        next.counters = { ...counters, staleEditsAfterDelivered: counters.staleEditsAfterDelivered + 1 };
      }
      return { state: next, effect: null };
    }
    case "wait":
    case "tick": {
      if (!state.pending || state.running) return { state, effect: null };
      if (now < state.pending.dueAt) return { state, effect: null };
      const runId = `run-${state.runCounter + 1}`;
      const pending = state.pending;
      const next = {
        ...state,
        pending: null,
        running: { runId, promptHash: pending.promptHash },
        runCounter: state.runCounter + 1,
        counters: { ...state.counters, runs: state.counters.runs + 1 },
      };
      return {
        state: next,
        effect: { type: "startRun", runId, promptHash: pending.promptHash, text: pending.text },
      };
    }
    case "runFinished": {
      if (!state.running || state.running.runId !== event.runId) return { state, effect: null };
      const running = state.running;
      const counters = { ...state.counters };
      let next = { ...state, running: null };
      if (event.promptHash !== state.currentHash || running.promptHash !== event.promptHash) {
        counters.staleDiscards++;
        next = { ...next, counters };
        return { state: next, effect: null };
      }
      counters.completed++;
      next = {
        ...next,
        delivered: event.map ?? { promptHash: event.promptHash },
        lastCompleted: {
          promptHash: event.promptHash,
          words: state.currentWords,
        },
        counters,
      };
      return { state: next, effect: null };
    }
    case "cancel":
      if (!state.running) return { state, effect: null };
      return { state: { ...state, running: null }, effect: null };
    case "dispose": {
      return {
        state: {
          ...state,
          disposed: true,
          delivered: null,
          pending: null,
          running: null,
          currentText: "",
          currentHash: promptHash(""),
          currentWords: 0,
        },
        effect: null,
      };
    }
    default:
      return { state, effect: null };
  }
}
