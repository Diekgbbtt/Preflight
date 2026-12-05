import { describe, expect, it } from "vitest";
import { HELD_OUT_PERCENT, loadSet, run, score, splitOf } from "./benchmark/rulesBenchmark";

describe("rules benchmark", () => {
  const vague = loadSet("vague");
  const good = loadSet("good");

  it("has at least as many good prompts as vague ones, with unique ids", () => {
    expect(vague.length).toBeGreaterThanOrEqual(168);
    expect(good.length).toBeGreaterThanOrEqual(vague.length);
    const ids = [...vague, ...good].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps a stable held-out part of roughly the configured size", () => {
    expect(splitOf("akg-001")).toBe(splitOf("akg-001"));
    const all = [...vague, ...good];
    const share = all.filter((p) => splitOf(p.id) === "held-out").length / all.length;
    expect(share).toBeGreaterThan(HELD_OUT_PERCENT / 100 - 0.08);
    expect(share).toBeLessThan(HELD_OUT_PERCENT / 100 + 0.08);
  });

  it("computes recall, false alarms and per-rule hits", () => {
    const r = score(
      [
        { id: "v1", flagged: true, rules: ["no-done", "vague-verb"] },
        { id: "v2", flagged: false, rules: ["no-done"] },
      ],
      [
        { id: "g1", flagged: true, rules: ["no-done"] },
        { id: "g2", flagged: false, rules: [] },
        { id: "g3", flagged: false, rules: [] },
        { id: "g4", flagged: false, rules: [] },
      ],
    );
    expect(r).toMatchObject({ caught: 1, falseAlarms: 1, recall: 0.5, falseAlarmRate: 0.25 });
    expect(r.rules[0]).toEqual({ rule: "no-done", vagueHits: 2, goodHits: 1 });
  });

  it("runs over the whole set without errors", () => {
    const r = run(vague, good);
    expect(r.dev.vague + r["held-out"].vague).toBe(vague.length);
    expect(r.dev.good + r["held-out"].good).toBe(good.length);
  });
});
