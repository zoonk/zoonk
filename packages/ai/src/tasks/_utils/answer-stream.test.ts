import { logError } from "@zoonk/utils/logger";
import { StreamProviderError, streamText, tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MODEL_SILENCE_MS, createAnswerStream } from "./answer-stream";

vi.mock("@zoonk/utils/logger", () => ({ logError: vi.fn() }));

const USAGE = {
  inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 1, total: 1 },
  outputTokens: { reasoning: 0, text: 1, total: 1 },
};

/** Sends `words` (if any), then nothing, until the call is aborted. */
function stallingModel(words: string) {
  return new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => ({
      stream: new ReadableStream({
        start(controller) {
          if (words) {
            controller.enqueue({ id: "answer", type: "text-start" });
            controller.enqueue({ delta: words, id: "answer", type: "text-delta" });
          }

          abortSignal?.addEventListener("abort", () => controller.error(abortSignal.reason));
        },
      }),
    }),
  });
}

/** Calls `lookUp`, a tool that never returns. */
function modelCallingStuckTool() {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({
            input: "{}",
            toolCallId: "call",
            toolName: "lookUp",
            type: "tool-call",
          });

          controller.enqueue({
            finishReason: { raw: "tool_calls", unified: "tool-calls" },
            type: "finish",
            usage: USAGE,
          });

          controller.close();
        },
      }),
    }),
  });
}

async function readToEnd(stream: { fullStream: AsyncIterable<{ type: string }> }) {
  const parts: string[] = [];

  for await (const part of stream.fullStream) {
    parts.push(part.type);
  }

  return parts;
}

describe(createAnswerStream, () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("logs what failed without the provider's message", () => {
    const error = new StreamProviderError({
      data: { prompt: "My name is Ana" },
      message: "Overloaded while reading: My name is Ana",
      statusCode: 503,
    });

    createAnswerStream({ task: "goal-tutor" }).options.onError({ error });

    expect(logError).toHaveBeenCalledExactlyOnceWith("[AI Answer Stream Error]", {
      code: undefined,
      isRetryable: true,
      name: "AI_StreamProviderError",
      statusCode: 503,
      task: "goal-tutor",
    });
  });

  it("ends a model that stops sending, after the words it sent", async () => {
    vi.useFakeTimers();
    const answer = createAnswerStream({ task: "goal-tutor" });
    const stream = streamText({ ...answer.options, model: stallingModel("Half an"), prompt: "Hi" });
    const parts = readToEnd(stream);

    await vi.advanceTimersByTimeAsync(MODEL_SILENCE_MS);

    await expect(parts).resolves.toContain("abort");
    await expect(stream.steps).rejects.toThrow("Chunk timeout");
    expect(answer.wroteWords()).toBe(true);

    expect(logError).toHaveBeenCalledWith("[AI Answer Stopped]", {
      finishedSteps: 0,
      reason: expect.stringContaining("Chunk timeout"),
      runningTools: [],
      task: "goal-tutor",
    });
  });

  it("ends an answer whose tool never returns, naming the tool", async () => {
    const answer = createAnswerStream({ task: "goal-tutor" });

    const stream = streamText({
      ...answer.options,
      model: modelCallingStuckTool(),
      prompt: "Hi",
      // The SDK's total deadline is a real-time signal; a short one stands in for it.
      timeout: { ...answer.options.timeout, totalMs: 50 },
      tools: {
        lookUp: tool({
          execute: () => Promise.withResolvers<string>().promise,
          inputSchema: z.object({}),
        }),
      },
    });

    await expect(readToEnd(stream)).resolves.toContain("abort");
    await expect(stream.steps).rejects.toThrow();
    expect(answer.wroteWords()).toBe(false);

    expect(logError).toHaveBeenCalledWith(
      "[AI Answer Stopped]",
      expect.objectContaining({ runningTools: ["lookUp"] }),
    );
  });
});
