import { wrapProvider } from "ai";
import { MockLanguageModelV4, MockProviderV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { type AiGeneration, registerAiGenerationSink } from "../../provenance/ai-generation-sink";
import { billedCallMiddleware } from "../../provenance/billed-calls";
import { runObjectTask } from "./run-object-task";

describe(runObjectTask, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    globalThis.zoonkAiGenerationSinks = undefined;
  });

  it("counts an answer nobody can use as a failed call, which no company is billed for", async () => {
    vi.stubEnv("E2E_TESTING", "false");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");

    const answered = new MockLanguageModelV4({
      doGenerate: {
        content: [{ text: '{"steps":[]}', type: "text" }],
        finishReason: { raw: "stop", unified: "stop" },
        usage: {
          inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 1, total: 1 },
          outputTokens: { reasoning: 0, text: 1, total: 1 },
        },
        warnings: [],
      },
    });

    vi.stubGlobal(
      "AI_SDK_DEFAULT_PROVIDER",
      wrapProvider({
        languageModelMiddleware: billedCallMiddleware,
        provider: new MockProviderV4({ languageModels: { "google/gemini-4-neon": answered } }),
      }),
    );

    const calls: AiGeneration[] = [];
    registerAiGenerationSink("ai-calls", (call) => void calls.push(call));

    await expect(
      runObjectTask({
        analytics: { holdId: "hold" },
        assertUsable: ({ steps }) => {
          if (steps.length === 0) {
            throw new Error("Nothing to show");
          }
        },
        fallbackModels: [],
        model: "google/gemini-4-neon",
        schema: z.object({ steps: z.array(z.string()) }),
        serviceTier: undefined,
        systemPrompt: "Find the steps.",
        task: "draft-lesson-from-recording",
        useFallback: false,
        userPrompt: "A recording",
      }),
    ).rejects.toThrow("Nothing to show");

    expect(calls.filter(({ pending }) => !pending)).toStrictEqual([
      expect.objectContaining({ context: { holdId: "hold" }, failed: true }),
    ]);
  });
});
