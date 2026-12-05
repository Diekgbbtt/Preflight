import { describe, expect, it } from "vitest";
import { createProvider, resolveProfile, type Config, type ModelProfile } from "../src/model";

const base: Config = {
  provider: "claude",
  model: "sonnet",
  thinkingEffort: "medium",
  quickModel: "haiku",
  deepModel: "sonnet",
  claudePath: "claude",
};

describe("resolveProfile", () => {
  it("resolves the defaults to explicit profiles", () => {
    expect(resolveProfile(base, "quick")).toEqual({ provider: "claude", model: "haiku", thinkingEffort: "medium" });
    expect(resolveProfile(base, "deep")).toEqual({ provider: "claude", model: "sonnet", thinkingEffort: "medium" });
  });

  it("prefers the mode override over the global model", () => {
    expect(resolveProfile({ ...base, quickModel: "haiku", model: "opus" }, "quick").model).toBe("haiku");
    expect(resolveProfile({ ...base, deepModel: "opus" }, "deep").model).toBe("opus");
  });

  it("falls back to the global model when the mode override is empty", () => {
    expect(resolveProfile({ ...base, quickModel: "" }, "quick").model).toBe("sonnet");
    expect(resolveProfile({ ...base, deepModel: "" }, "deep").model).toBe("sonnet");
  });

  it("falls back to the global model when the override is whitespace only", () => {
    expect(resolveProfile({ ...base, quickModel: "   " }, "quick").model).toBe("sonnet");
  });

  it("falls back to the mode default when both the override and the global model are empty", () => {
    const settings = { ...base, model: "", quickModel: "", deepModel: "" };
    expect(resolveProfile(settings, "quick").model).toBe("haiku");
    expect(resolveProfile(settings, "deep").model).toBe("sonnet");
  });

  it("falls back to the mode default when the global model is whitespace only", () => {
    const settings = { ...base, model: "  ", quickModel: "", deepModel: "" };
    expect(resolveProfile(settings, "quick").model).toBe("haiku");
  });

  it("passes the provider and thinking effort through untouched", () => {
    const profile = resolveProfile({ ...base, provider: "codex", thinkingEffort: "high" }, "deep");
    expect(profile.provider).toBe("codex");
    expect(profile.thinkingEffort).toBe("high");
  });

  it("passes a provider-native effort value through untouched", () => {
    const profile = resolveProfile({ ...base, thinkingEffort: "xhigh" }, "deep");
    expect(profile.thinkingEffort).toBe("xhigh");
  });

  it("resolves independently of any VS Code scope: two plain Config objects stay separate", () => {
    const user: Config = { ...base, thinkingEffort: "low" };
    const workspace: Config = { ...base, thinkingEffort: "high", deepModel: "opus" };
    expect(resolveProfile(user, "deep").thinkingEffort).toBe("low");
    expect(resolveProfile(workspace, "deep")).toEqual({ provider: "claude", model: "opus", thinkingEffort: "high" });
  });
});

describe("createProvider", () => {
  const claudeProfile: ModelProfile = { provider: "claude", model: "sonnet", thinkingEffort: "medium" };
  const codexProfile: ModelProfile = { provider: "codex", model: "gpt-5", thinkingEffort: "high" };
  const config: Config = { ...base };

  it("binds a Claude profile to the Claude adapter", () => {
    const provider = createProvider(claudeProfile, config);
    expect(provider.capabilities).toEqual({
      structuredOutput: true,
      thinkingEffort: true,
      maxContextTokens: 200_000,
      cost: { inputPerMTok: 2, outputPerMTok: 10 },
      supportsInstructionFiles: true,
    });
  });

  it.each([
    ["claude-3-5-haiku-latest", { inputPerMTok: 0.1, outputPerMTok: 0.5 }],
    ["sonnet", { inputPerMTok: 2, outputPerMTok: 10 }],
    ["opus-4-5", { inputPerMTok: 4, outputPerMTok: 20 }],
    ["mystery-model", { inputPerMTok: 0, outputPerMTok: 0 }],
  ])("prices model %s from the capability matrix", (model, cost) => {
    const provider = createProvider({ provider: "claude", model, thinkingEffort: "medium" }, config);
    expect(provider.capabilities.cost).toEqual(cost);
  });

  it("binds a Codex profile to the structured-output adapter", () => {
    const provider = createProvider(codexProfile, config);
    expect(provider.capabilities).toEqual({
      structuredOutput: true,
      thinkingEffort: true,
      maxContextTokens: 200_000,
      cost: { inputPerMTok: 0, outputPerMTok: 0 },
      supportsInstructionFiles: true,
    });
  });

  it("accepts a valid Claude profile and never rejects the default profile for its effort", () => {
    const provider = createProvider(claudeProfile, config);
    expect(provider.validateProfile(claudeProfile)).toEqual({ ok: true });
    expect(provider.validateProfile({ provider: "claude", model: "haiku", thinkingEffort: "high" })).toEqual({ ok: true });
  });

  it("rejects a profile whose provider is not claude", () => {
    const provider = createProvider(claudeProfile, config);
    const result = provider.validateProfile(codexProfile);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("claude");
  });

  it("rejects an empty model without throwing", () => {
    const provider = createProvider(claudeProfile, config);
    const result = provider.validateProfile({ provider: "claude", model: "   ", thinkingEffort: "medium" });
    expect(result.ok).toBe(false);
  });

  it("accepts any non-empty provider-native thinking effort", () => {
    const provider = createProvider(claudeProfile, config);
    for (const thinkingEffort of ["low", "medium", "high", "xhigh", "max", "custom"]) {
      expect(provider.validateProfile({ provider: "claude", model: "sonnet", thinkingEffort })).toEqual({ ok: true });
    }
  });

  it("rejects an empty thinking effort", () => {
    const provider = createProvider(claudeProfile, config);
    const result = provider.validateProfile({ provider: "claude", model: "sonnet", thinkingEffort: "   " });
    expect(result.ok).toBe(false);
  });

  it("chooses a Codex default when no model is configured", () => {
    expect(resolveProfile({ ...base, provider: "codex", model: "", quickModel: "", deepModel: "" }, "quick"))
      .toEqual({ provider: "codex", model: "gpt-5.4", thinkingEffort: "medium" });
  });

  it("validates a Codex profile and rejects a request targeting a different model", async () => {
    const provider = createProvider(codexProfile, config);
    expect(provider.validateProfile(codexProfile)).toEqual({ ok: true });
    await expect(provider.complete({ system: "s", user: "u", model: "other" })).rejects.toMatchObject({ code: "provider-missing" });
  });

  it("throws for an unknown provider at runtime", () => {
    expect(() => createProvider({ ...claudeProfile, provider: "openai" as ModelProfile["provider"] }, config)).toThrow(/Unknown model provider/);
  });
});
