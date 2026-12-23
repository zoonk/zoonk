import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type AiGeneration,
  captureAiGeneration,
  registerAiGenerationSink,
} from "./ai-generation-sink";

const generation: AiGeneration = {
  provenance: {
    generatedAt: "2026-10-06T12:00:00.000Z",
    latencyMs: 100,
    model: "openai/gpt-6-luna",
    promptVersion: "version",
    provider: "openai",
    requestedModel: "openai/gpt-6-luna",
    runId: "run-1",
    usage: { inputTokens: 10, outputTokens: 5 },
  },
  task: "lesson-explanation",
};

function stubProductionEnvironment() {
  vi.stubEnv("E2E_TESTING", "false");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VITEST", "false");
}

describe(captureAiGeneration, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.zoonkAiGenerationSinks = undefined;
  });

  it("sends nothing under tests even when a sink is registered", async () => {
    const sink = vi.fn(async () => {});
    registerAiGenerationSink("analytics", sink);

    await captureAiGeneration(generation);

    expect(sink).not.toHaveBeenCalled();
  });

  it("never fails the generation when a sink fails, and still reaches the others", async () => {
    stubProductionEnvironment();
    const log = vi.fn();

    registerAiGenerationSink("analytics", async () => {
      throw new Error("PostHog is down");
    });

    registerAiGenerationSink("log", log);

    await expect(captureAiGeneration(generation)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
  });

  it("fails the caller when the record of a call a company pays for can't be saved", async () => {
    stubProductionEnvironment();

    registerAiGenerationSink("ai-calls", async () => {
      throw new Error("The database is away");
    });

    await expect(captureAiGeneration(generation)).resolves.toBeUndefined();

    await expect(
      captureAiGeneration({ ...generation, context: { holdId: "hold-1" } }),
    ).rejects.toThrow("The database is away");
  });
});
