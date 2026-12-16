import { Experimental_DecisionLanguageModel } from "@ai-sdk/provider-utils/experimental-decision";
import { experimental_decide } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { blockTestGatewayFetch } from "../_utils/block-test-gateway-fetch";
import { type AiGeneration, registerAiGenerationSink } from "../provenance/ai-generation-sink";
import { gateMemoryFact } from "../tasks/memory/memory-gate";
import { selectRelevantMemoryFacts } from "../tasks/memory/memory-relevance";
import { evaluateQuestions } from "./evaluate-questions";
import { type EvaluationRunRecord, registerEvaluationRunSink } from "./evaluation-run-sink";
import { EvaluationTimeoutError } from "./evaluation-timeout";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("../tasks/memory/memory-gate.prompt.md", () => ({ default: "Gate." }));
vi.mock("../tasks/memory/memory-relevance.prompt.md", () => ({ default: "Relevant?" }));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  experimental_decide: vi.fn(),
}));

const evaluation = {
  fallbackModel: "openai/gpt-6-luna",
  input: { REQUEST: "Calculate a percentage" },
  questions: { same: { instructions: "Is it the same skill?", type: "boolean" } },
  task: "library-identity-decision",
} as const;

function expireDeadlines() {
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() =>
    AbortSignal.abort(new DOMException("The operation timed out.", "TimeoutError")),
  );
}

describe(evaluateQuestions, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    globalThis.zoonkAiGenerationSinks = undefined;
    globalThis.zoonkEvaluationRunSink = undefined;
  });

  it("keeps memory decisions personal through a fallback without logging the fact or evidence", async () => {
    vi.stubEnv("E2E_TESTING", "false");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
    const calls: AiGeneration[] = [];
    const records: EvaluationRunRecord[] = [];

    registerAiGenerationSink("ai-calls", (event) => {
      calls.push(event);
    });

    registerEvaluationRunSink(async (record) => {
      records.push(record);
    });

    const yes = { probability: 1, type: "boolean" } as const;

    vi.mocked(experimental_decide)
      .mockRejectedValueOnce(new Error("private provider detail"))
      .mockResolvedValue({
        answers: { explicitlyAsked: yes, lasting: yes, relevant: yes, sensitive: yes },
        providerMetadata: undefined,
        response: { modelId: "mock", timestamp: new Date() },
        rounding: undefined,
        usage: { inputTokens: 100, outputTokens: 1, totalTokens: 101 },
        warnings: [],
      });

    const analytics = { contentScope: "personal", distinctId: "learner", goalId: "goal" } as const;

    const candidate = {
      category: "routine",
      evidence: "private evidence",
      statement: "private fact",
    } as const;

    await gateMemoryFact({ analytics, candidate });

    await selectRelevantMemoryFacts({
      analytics,
      facts: [candidate],
      limit: 1,
      need: "private need",
    });

    expect(records).toMatchObject([
      { ...analytics, input: null, task: "memory-gate" },
      { ...analytics, input: null, task: "memory-relevance" },
    ]);

    const ends = calls.filter((call) => !call.pending);

    expect(ends).toMatchObject([
      { context: analytics, failed: true, task: "memory-gate" },
      { context: analytics, provenance: { runId: records[0]?.runId }, task: "memory-gate" },
      { context: analytics, provenance: { runId: records[1]?.runId }, task: "memory-relevance" },
    ]);

    expect(calls.filter((call) => call.pending).map((call) => call.provenance.runId)).toStrictEqual(
      ends.map((call) => call.provenance.runId),
    );

    expect(JSON.stringify({ calls, records })).not.toContain("private");
  });

  it("reports a deadline that ran out while the model's retries waited as a timeout, after trying the fallback", async () => {
    expireDeadlines();

    // The AI SDK ends a retry's wait with an AbortError when the call's signal aborts.
    vi.mocked(experimental_decide).mockRejectedValue(
      new DOMException("Delay was aborted", "AbortError"),
    );

    const thrown = await evaluateQuestions(evaluation).catch((error: unknown) => error);

    // A workflow step never retries an AbortError; a timeout is retried once the provider recovers.
    expect(thrown).toBeInstanceOf(EvaluationTimeoutError);
    expect(experimental_decide).toHaveBeenCalledTimes(2);
  });

  it("doesn't rerun a call the test kill switch blocked on the fallback, which it blocks too", async () => {
    const blocked = await blockTestGatewayFetch("https://ai-gateway.test").catch(
      (error: unknown) => error,
    );

    vi.mocked(experimental_decide).mockRejectedValue(blocked);

    await expect(evaluateQuestions(evaluation)).rejects.toBe(blocked);
    expect(experimental_decide).toHaveBeenCalledOnce();
  });

  it("asks a native fallback through the gateway's decision model, not the language adapter", async () => {
    vi.mocked(experimental_decide)
      .mockRejectedValueOnce(new Error("The provider refused the request"))
      .mockResolvedValueOnce({
        answers: { same: { probability: 0.9, type: "boolean" } },
        providerMetadata: undefined,
        response: { modelId: "baseten/mammoth-1", timestamp: new Date() },
        rounding: undefined,
        usage: { inputTokens: 100, outputTokens: 1, totalTokens: 101 },
        warnings: [],
      });

    await expect(
      evaluateQuestions({ ...evaluation, fallbackModel: "baseten/mammoth-1" }),
    ).resolves.toMatchObject({ model: "baseten/mammoth-1" });

    const fallbackModel = vi.mocked(experimental_decide).mock.calls[1]?.[0].model;

    expect(fallbackModel).toMatchObject({ modelId: "baseten/mammoth-1" });
    expect(fallbackModel).not.toBeInstanceOf(Experimental_DecisionLanguageModel);
  });
});
