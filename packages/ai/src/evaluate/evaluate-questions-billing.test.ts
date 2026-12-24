import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AiGeneration, registerAiGenerationSink } from "../provenance/ai-generation-sink";
import { type BilledCall, meterBilledCalls } from "../provenance/billed-calls";
import { runUnderHold } from "../provenance/hold";
import { evaluateQuestions } from "./evaluate-questions";

const MODEL = "openai/gpt-6-luna";

const answers = vi.hoisted(() => ({ text: "" }));

vi.mock("server-only", () => ({}));

vi.mock("../gateway", async () => {
  const { MockLanguageModelV4: Mock } = await import("ai/test");

  return {
    zoonkGateway: {
      languageModel: () =>
        new Mock({
          doGenerate: async () => ({
            content: [{ text: answers.text, type: "text" }],
            finishReason: { raw: "stop", unified: "stop" },
            usage: {
              inputTokens: { cacheRead: 0, cacheWrite: 0, noCache: 1000, total: 1000 },
              outputTokens: { reasoning: 0, text: 500, total: 500 },
            },
            warnings: [],
          }),
          modelId: MODEL,
        }),
    },
  };
});

function decide() {
  return evaluateQuestions({
    input: { QUESTION: "How do plants make food?" },
    model: MODEL,
    questions: { isGeneral: { instructions: "Is it general?", type: "boolean" } },
    task: "question-generality",
  });
}

function watchLogged() {
  const logged: AiGeneration[] = [];

  registerAiGenerationSink("ai-calls", (generation) => {
    if (!generation.pending) {
      logged.push(generation);
    }
  });

  return logged;
}

describe("a decision a language model answers", () => {
  beforeEach(() => {
    vi.stubEnv("E2E_TESTING", "false");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "false");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.zoonkAiGenerationSinks = undefined;
  });

  it("logs its billed call, marked failed, when its parser rejects the answer", async () => {
    answers.text = "not JSON";
    const logged = watchLogged();
    const billed: BilledCall[] = [];

    await expect(meterBilledCalls(billed, decide)).rejects.toThrow();

    expect(billed.map((call) => call.usage.inputTokens)).toStrictEqual([1000]);

    expect(
      logged.map(({ failed, provenance, task }) => ({
        failed,
        inputTokens: provenance.usage.inputTokens,
        task,
      })),
    ).toStrictEqual([{ failed: true, inputTokens: 1000, task: "question-generality" }]);
  });

  it("stays on the bill of the company that admitted it, and on nobody's without one", async () => {
    answers.text = JSON.stringify({ q0: 0.9 });
    const logged = watchLogged();

    await runUnderHold("company-hold", decide);
    await decide();

    expect(logged.map((call) => call.context?.holdId)).toStrictEqual(["company-hold", undefined]);
  });
});
