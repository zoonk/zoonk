import {
  APICallError,
  NoObjectGeneratedError,
  Output,
  generateText,
  streamText,
  tool,
  wrapLanguageModel,
  wrapProvider,
} from "ai";
import { MockLanguageModelV4, MockProviderV4, convertArrayToReadableStream } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { noPromptTrainingMiddleware } from "../data-protection";
import { promptCacheMiddleware } from "../prompt-cache";
import { checkSentenceOrders } from "../tasks/language/check-sentence-orders";
import { type AiGeneration, registerAiGenerationSink } from "./ai-generation-sink";
import {
  type BilledCall,
  billedCallMiddleware,
  meterAsExtra,
  meterBilledCalls,
} from "./billed-calls";
import { runTaskGeneration, streamTaskGeneration } from "./run-task-generation";

vi.mock("server-only", () => ({}));
vi.mock("../tasks/language/check-sentence-orders.prompt.md", () => ({ default: "Check orders." }));

const MODEL = "openai/gpt-6-sol";
const SYSTEM_PROMPT = "You name courses.";
const schema = z.object({ title: z.string() });

function usage(inputTokens: number) {
  return {
    inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: inputTokens, total: inputTokens },
    outputTokens: { reasoning: 0, text: 500, total: 500 },
  };
}

/** As the default provider serves a gateway model id. */
function answering(text: string, inputTokens = 1000) {
  return wrapLanguageModel({
    middleware: billedCallMiddleware,
    model: new MockLanguageModelV4({
      doGenerate: {
        content: [{ text, type: "text" }],
        finishReason: { raw: "stop", unified: "stop" },
        usage: usage(inputTokens),
        warnings: [],
      },
      doStream: {
        stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          { id: "1", type: "text-start" },
          { delta: text, id: "1", type: "text-delta" },
          { id: "1", type: "text-end" },
          {
            finishReason: { raw: "stop", unified: "stop" },
            type: "finish",
            usage: usage(inputTokens),
          },
        ]),
      },
      modelId: MODEL,
      provider: "gateway",
    }),
  });
}

function nameCourse(text: string, inputTokens?: number) {
  return runTaskGeneration({
    generate: () =>
      generateText({
        instructions: SYSTEM_PROMPT,
        model: answering(text, inputTokens),
        output: Output.object({ schema }),
        prompt: "Photosynthesis",
      }),
    systemPrompt: SYSTEM_PROMPT,
    task: "course-details",
  });
}

function watchLoggedRuns() {
  const logged: AiGeneration[] = [];
  const pending: AiGeneration[] = [];

  registerAiGenerationSink("ai-calls", (generation) => {
    (generation.pending ? pending : logged).push(generation);
  });

  return {
    logged,
    pending,
    runs: () =>
      logged.map(({ failed, provenance }) => ({
        failed: failed === true,
        inputTokens: provenance.usage.inputTokens,
      })),
  };
}

describe("billed calls", () => {
  beforeEach(() => {
    vi.stubEnv("E2E_TESTING", "false");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    globalThis.zoonkAiGenerationSinks = undefined;
  });

  it.each([
    new DOMException("private detail", "AbortError"),
    new DOMException("private detail", "TimeoutError"),
    new APICallError({
      isRetryable: false,
      message: "private detail",
      requestBodyValues: {},
      statusCode: 503,
      url: "https://example.test",
    }),
  ])("records an unanswered $name without billing it or keeping the prompt", async (error) => {
    const log = watchLoggedRuns();
    const billed: BilledCall[] = [];

    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw error;
      },
      modelId: MODEL,
      provider: "gateway",
    });

    vi.stubGlobal(
      "AI_SDK_DEFAULT_PROVIDER",
      wrapProvider({
        languageModelMiddleware: [
          noPromptTrainingMiddleware,
          promptCacheMiddleware,
          billedCallMiddleware,
        ],
        provider: new MockProviderV4({ languageModels: { [MODEL]: model } }),
      }),
    );

    const analytics = { contentScope: "personal", distinctId: "learner", goalId: "goal" } as const;

    const run = meterBilledCalls(billed, () =>
      checkSentenceOrders({
        analytics,
        learnerLanguage: "en",
        model: MODEL,
        sentences: [
          {
            sentence: "private prompt",
            sentenceCandidates: ["example"],
            translation: "example",
            translationCandidates: [],
          },
        ],
        targetLanguage: "pt",
      }),
    );

    await expect(run).rejects.toBe(error);
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: undefined }]);

    expect(log.logged[0]).toMatchObject({
      context: analytics,
      provenance: { model: MODEL },
      task: "check-sentence-orders",
    });

    expect(log.pending.map((entry) => entry.provenance.runId)).toStrictEqual([
      log.logged[0]?.provenance.runId,
    ]);

    expect(JSON.stringify(log)).not.toContain("private");
    expect(billed).toHaveLength(0);
  });

  it("logs the call behind a run whose answer fails its schema, marked failed", async () => {
    const log = watchLoggedRuns();
    const error = await nameCourse('{"name":"Plants"}').catch((error_: unknown) => error_);

    expect(error).toBeInstanceOf(NoObjectGeneratedError);
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: 1000 }]);
    expect(log.logged[0]).toMatchObject({ provenance: { model: MODEL }, task: "course-details" });
  });

  it("logs a streamed call that its run reads to an answer off its schema", async () => {
    const log = watchLoggedRuns();

    const run = runTaskGeneration({
      generate: async () => {
        const generation = streamText({
          model: answering("not json"),
          output: Output.object({ schema }),
          prompt: "Photosynthesis",
        });

        await generation.output;
        return { finalStep: await generation.finalStep, steps: await generation.steps };
      },
      systemPrompt: SYSTEM_PROMPT,
      task: "skill-graph",
    });

    await expect(run).rejects.toThrow();
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: 1000 }]);
  });

  it("marks a billed stream failed when the structured answer fails its schema", async () => {
    const log = watchLoggedRuns();

    const { generation, provenance } = streamTaskGeneration({
      model: MODEL,
      stream: () =>
        streamText({ model: answering("not json"), output: Output.object({ schema }), prompt: "" }),
      systemPrompt: SYSTEM_PROMPT,
      task: "course-outline",
    });

    await expect(generation.output).rejects.toThrow();
    await expect(provenance).resolves.toMatchObject({ usage: { inputTokens: 1000 } });
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: 1000 }]);
  });

  it("counts the tokens of the steps a stream finished before a later step failed", async () => {
    const log = watchLoggedRuns();

    const model = new MockLanguageModelV4({
      doStream: vi
        .fn()
        .mockResolvedValueOnce({
          stream: convertArrayToReadableStream([
            { type: "stream-start", warnings: [] },
            { input: "{}", toolCallId: "call-1", toolName: "search", type: "tool-call" },
            {
              finishReason: { raw: "tool_calls", unified: "tool-calls" },
              type: "finish",
              usage: usage(700),
            },
          ]),
        })
        .mockRejectedValueOnce(new Error("The provider is down.")),
      modelId: MODEL,
    });

    const { generation, provenance } = streamTaskGeneration({
      model: MODEL,
      stream: () =>
        streamText({
          model,
          onError: () => {},
          prompt: "",
          stopWhen: () => false,
          tools: { search: tool({ execute: async () => "found", inputSchema: z.object({}) }) },
        }),
      systemPrompt: SYSTEM_PROMPT,
      task: "goal-tutor",
    });

    await generation.consumeStream();

    await expect(provenance).resolves.toMatchObject({ usage: { inputTokens: 700 } });
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: 700 }]);
  });

  it("logs a stream stopped after a billed step as failed, with that step's tokens", async () => {
    const log = watchLoggedRuns();
    const stop = new AbortController();

    const model = wrapLanguageModel({
      middleware: billedCallMiddleware,
      model: new MockLanguageModelV4({
        doStream: vi
          .fn()
          .mockResolvedValueOnce({
            stream: convertArrayToReadableStream([
              { type: "stream-start", warnings: [] },
              { input: "{}", toolCallId: "call-1", toolName: "search", type: "tool-call" },
              {
                finishReason: { raw: "tool_calls", unified: "tool-calls" },
                type: "finish",
                usage: usage(700),
              },
            ]),
          })
          .mockImplementationOnce(async () => {
            stop.abort(new Error("The answer ran past its deadline."));
            return { stream: new ReadableStream() };
          }),
        modelId: MODEL,
        provider: "gateway",
      }),
    });

    const { generation, provenance } = streamTaskGeneration({
      model: MODEL,
      stream: () =>
        streamText({
          abortSignal: stop.signal,
          model,
          prompt: "",
          stopWhen: () => false,
          tools: { search: tool({ execute: async () => "found", inputSchema: z.object({}) }) },
        }),
      systemPrompt: SYSTEM_PROMPT,
      task: "goal-tutor",
    });

    await generation.consumeStream();

    await expect(provenance).rejects.toThrow("deadline");
    expect(log.runs()).toStrictEqual([{ failed: true, inputTokens: 700 }]);
  });

  it("logs a stream stopped before any call answered as one failed call of its model", async () => {
    const log = watchLoggedRuns();
    const stop = new AbortController();

    const model = new MockLanguageModelV4({
      doStream: async () => {
        stop.abort(new Error("The model sent nothing before its deadline."));
        return { stream: new ReadableStream() };
      },
      modelId: MODEL,
    });

    const { generation, provenance } = streamTaskGeneration({
      model: MODEL,
      stream: () => streamText({ abortSignal: stop.signal, model, prompt: "" }),
      systemPrompt: SYSTEM_PROMPT,
      task: "goal-tutor",
    });

    await generation.consumeStream();

    await expect(provenance).rejects.toThrow("deadline");

    expect(log.logged.map(({ failed, provenance: run }) => [failed, run.model])).toStrictEqual([
      [true, MODEL],
    ]);
  });

  it("leaves a nested run's calls to it when the run around it fails", async () => {
    const log = watchLoggedRuns();

    const outer = runTaskGeneration({
      generate: async () => {
        await nameCourse('{"title":"Plants"}');
        throw new Error("The outline needs more chapters.");
      },
      systemPrompt: SYSTEM_PROMPT,
      task: "course-outline",
    });

    await expect(outer).rejects.toThrow("more chapters");
    expect(log.runs()).toStrictEqual([{ failed: false, inputTokens: 1000 }]);
  });
});

describe(meterBilledCalls, () => {
  it("meters every call its work makes, whether its runs pass or throw, marking extra work's", async () => {
    const calls: BilledCall[] = [];

    const work = meterBilledCalls(calls, async () => {
      await nameCourse('{"title":"Kept"}', 1000);
      await nameCourse('{"name":"Rejected"}', 2000).catch(() => null);
      await meterAsExtra(() => nameCourse('{"name":"Checked"}', 3000));
    });

    await expect(work).rejects.toThrow(NoObjectGeneratedError);

    expect(calls.map((call) => [call.model, call.usage.inputTokens, call.extra])).toStrictEqual([
      [MODEL, 1000, false],
      [MODEL, 2000, false],
      [MODEL, 3000, true],
    ]);
  });
});
