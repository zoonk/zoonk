import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { logWarning } from "@zoonk/utils/logger";
import { StreamProviderError, streamText, tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createAnswerStream } from "./answer-stream";
import type * as Logger from "@zoonk/utils/logger";

vi.mock("@zoonk/utils/logger", async (importOriginal) => ({
  ...(await importOriginal<typeof Logger>()),

  logWarning: vi.fn(),
}));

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

/** The first call's stream fails with OpenAI's 503 before any word; the next one answers. */
function modelOverloadedOnce() {
  let calls = 0;

  return new MockLanguageModelV4({
    doStream: async () => {
      calls += 1;
      const overloaded = calls === 1;

      return {
        stream: new ReadableStream({
          start(controller) {
            if (overloaded) {
              controller.enqueue({
                error: new StreamProviderError({ message: "Overloaded", statusCode: 503 }),
                type: "error",
              });
            } else {
              controller.enqueue({ id: "answer", type: "text-start" });
              controller.enqueue({ delta: "Hello", id: "answer", type: "text-delta" });
              controller.enqueue({ id: "answer", type: "text-end" });

              controller.enqueue({
                finishReason: { raw: "stop", unified: "stop" },
                type: "finish",
                usage: USAGE,
              });
            }

            controller.close();
          },
        }),
      };
    },
  });
}

/** Every call's stream fails with a 503 before any word. */
function modelAlwaysOverloaded() {
  const calls = { count: 0 };

  const model = new MockLanguageModelV4({
    doStream: async () => {
      calls.count += 1;

      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({
              error: new StreamProviderError({ message: "Overloaded", statusCode: 503 }),
              type: "error",
            });

            controller.close();
          },
        }),
      };
    },
  });

  return { calls, model };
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

    expect(logWarning).toHaveBeenCalledExactlyOnceWith("[AI Answer Stream Error]", {
      code: undefined,
      isRetryable: true,
      name: "AI_StreamProviderError",
      statusCode: 503,
      task: "goal-tutor",
    });
  });

  it("sends no failure report for an answer that recovers from a 503 before its first word", async () => {
    vi.useFakeTimers();
    const reports = recordFailureReports();
    const answer = createAnswerStream({ task: "goal-tutor" });
    const stream = streamText({ ...answer.options, model: modelOverloadedOnce(), prompt: "Hi" });
    const text = stream.text;

    await vi.runAllTimersAsync();

    await expect(text).resolves.toBe("Hello");
    expect(reports).toStrictEqual([]);
  });

  it("stops asking an overloaded provider after the SDK's own retries", async () => {
    vi.useFakeTimers();
    const { calls, model } = modelAlwaysOverloaded();
    const answer = createAnswerStream({ task: "goal-tutor" });
    const parts = readToEnd(streamText({ ...answer.options, model, prompt: "Hi" }));

    await vi.runAllTimersAsync();
    await parts;

    expect(calls.count).toBe(3);
  });

  it("ends a model that stops sending, after the words it sent", async () => {
    vi.useFakeTimers();
    const answer = createAnswerStream({ task: "goal-tutor" });
    const stream = streamText({ ...answer.options, model: stallingModel("Half an"), prompt: "Hi" });
    const parts = readToEnd(stream);

    await vi.advanceTimersByTimeAsync(answer.options.timeout.chunkMs);

    await expect(parts).resolves.toContain("abort");
    await expect(stream.steps).rejects.toThrow("Chunk timeout");
    expect(answer.wroteWords()).toBe(true);

    expect(logWarning).toHaveBeenCalledWith("[AI Answer Stopped]", {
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

    expect(logWarning).toHaveBeenCalledWith(
      "[AI Answer Stopped]",
      expect.objectContaining({ runningTools: ["lookUp"] }),
    );
  });
});
