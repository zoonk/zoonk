import { randomUUID } from "node:crypto";
import { Output, generateText, wrapProvider } from "ai";
import { MockLanguageModelV4, MockProviderV4, convertArrayToReadableStream } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { type BatchedAnswer, answerCallMiddleware, holdCallMiddleware } from "./batch-turn";
import { isBatchPending, takeCallTurn } from "./batched-call";
import { zoonkGateway } from "./gateway";
import { billedCallMiddleware } from "./provenance/billed-calls";
import { runTaskGeneration } from "./provenance/run-task-generation";

const MODEL = "anthropic/claude-opus-5.6";
const defaultProvider = globalThis.AI_SDK_DEFAULT_PROVIDER;

function toResult(text: string): BatchedAnswer {
  return {
    content: [{ text, type: "text" }],
    finishReason: { raw: "end_turn", unified: "stop" },
    usage: {
      inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 1_000_000, total: 1_000_000 },
      outputTokens: { reasoning: 0, text: 0, total: 0 },
    },
    warnings: [],
  };
}

const model = new MockLanguageModelV4({
  doGenerate: async () => toResult('{"word":"live"}'),
  modelId: MODEL,
});

const batches = new Map<string, unknown>();
let batched: string | null = null;

type Batch = ReturnType<typeof zoonkGateway.experimental_batch>;

const batch: Batch = {
  doGetBatchResults: async () =>
    convertArrayToReadableStream([
      batched
        ? { id: "call", result: toResult(batched), status: "succeeded", type: "text" }
        : { id: "call", status: "expired", type: "text" },
    ]),
  doGetBatchStatus: async () => ({ status: batched ? "completed" : "pending" }),
  doStartBatch: async ({ providerOptions, requests }) => {
    const batchId = z.string().parse(providerOptions?.gateway?.idempotencyKey);
    batches.set(batchId, requests[0]);
    return { batchId, status: "pending", warnings: [] };
  },
  provider: "gateway",
  specificationVersion: "v4",
  supportedUrls: {},
};

function askForWord() {
  return runTaskGeneration({
    generate: () =>
      generateText({
        instructions: "Say one word.",
        model: MODEL,
        output: Output.object({ schema: z.object({ word: z.string() }) }),
        prompt: "Go",
      }),
    systemPrompt: "Say one word.",
    task: "test",
  }).then(({ provenance, result }) => ({ provenance, word: result.output.word }));
}

async function start() {
  const started = await takeCallTurn({ ask: askForWord, key: randomUUID(), turn: "start" });

  if (!("batchId" in started)) {
    throw new Error("Expected a batch");
  }

  return started.batchId;
}

describe("a call made in a batch", () => {
  beforeEach(() => {
    batched = null;
    batches.clear();
    model.doGenerateCalls.length = 0;
    vi.spyOn(zoonkGateway, "experimental_batch").mockReturnValue(batch);

    globalThis.AI_SDK_DEFAULT_PROVIDER = wrapProvider({
      languageModelMiddleware: [holdCallMiddleware, billedCallMiddleware, answerCallMiddleware],
      provider: new MockProviderV4({ languageModels: { [MODEL]: model } }),
    });
  });

  afterEach(() => {
    globalThis.AI_SDK_DEFAULT_PROVIDER = defaultProvider;
    vi.restoreAllMocks();
  });

  it("sends the call the task would have made, and reads its answer at the batch's price", async () => {
    const batchId = await start();

    await expect(isBatchPending(batchId)).resolves.toBe(true);
    expect(model.doGenerateCalls).toHaveLength(0);

    expect(batches.get(batchId)).toMatchObject({
      modelId: MODEL,
      options: { prompt: [{ content: "Say one word.", role: "system" }, { role: "user" }] },
    });

    batched = '{"word":"batched"}';

    const read = await takeCallTurn({ ask: askForWord, key: "", turn: { batchId } });
    const live = await askForWord();

    expect(read).toMatchObject({
      answer: { provenance: { model: MODEL, serviceTier: "batch" }, word: "batched" },
    });

    const batchedUsd = "answer" in read ? read.answer.provenance.costUsd : undefined;

    expect(batchedUsd).toBeCloseTo((live.provenance.costUsd ?? 0) / 2);
  });

  it("starts one batch for the same call sent twice", async () => {
    const key = randomUUID();
    await takeCallTurn({ ask: askForWord, key, turn: "start" });
    await takeCallTurn({ ask: askForWord, key, turn: "start" });

    expect(batches.size).toBe(1);
  });

  it.each([
    ["never answered", null],
    ["answered with something else", '{"other":1}'],
  ])("asks now when the batch %s", async (_name, answer) => {
    const batchId = await start();
    batched = answer;

    await expect(
      takeCallTurn({ ask: askForWord, key: "", turn: { batchId } }),
    ).resolves.toMatchObject({ answer: { word: "live" } });

    expect(model.doGenerateCalls).toHaveLength(1);
  });
});
