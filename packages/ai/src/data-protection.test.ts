import { describe, expect, it } from "vitest";
import {
  type PromptTrainingInput,
  noPromptTrainingMiddleware,
  runUnderPromptTrainingRule,
} from "./data-protection";

type TextTransform = NonNullable<typeof noPromptTrainingMiddleware.transformParams>;
type TextParams = Parameters<TextTransform>[0]["params"];

async function transformText(providerOptions?: TextParams["providerOptions"]) {
  const params = await noPromptTrainingMiddleware.transformParams?.({
    model: { modelId: "deepseek/deepseek-v4-flash" } as Parameters<TextTransform>[0]["model"],
    params: { prompt: [], providerOptions } as TextParams,
    type: "generate",
  });

  return params?.providerOptions;
}

function decide(input: PromptTrainingInput & { contentScope?: "personal" | "shared" }) {
  return runUnderPromptTrainingRule({ ...input, generate: () => transformText() }).then(
    (options) => !options?.gateway?.disallowPromptTraining,
  );
}

describe("the prompt-training rule", () => {
  it("allows training only for a Library task run for shared content", async () => {
    await expect(decide({ contentScope: "shared", libraryInput: true })).resolves.toBe(true);
  });

  it("keeps content made for one learner away from providers that train", async () => {
    await expect(decide({ contentScope: "personal", libraryInput: true })).resolves.toBe(false);
  });

  it("keeps a learner's own input away from them, even when its result is shared", async () => {
    await expect(decide({ contentScope: "shared" })).resolves.toBe(false);
    await expect(decide({ contentScope: "shared", libraryInput: false })).resolves.toBe(false);
  });

  it("keeps a call that doesn't say its scope away from them", async () => {
    await expect(decide({ libraryInput: true })).resolves.toBe(false);
    await expect(decide({})).resolves.toBe(false);
  });
});

describe("the no-training middleware", () => {
  it("adds the gateway's no-training filter to a call outside any run and keeps its options", async () => {
    await expect(
      transformText({
        gateway: { models: ["google/gemini-3.8-flash"], serviceTier: "flex" },
        openai: { store: false },
      }),
    ).resolves.toStrictEqual({
      gateway: {
        disallowPromptTraining: true,
        models: ["google/gemini-3.8-flash"],
        serviceTier: "flex",
      },
      openai: { store: false },
    });
  });

  it("filters a learner's call, and its task can't turn the filter off", async () => {
    const options = await runUnderPromptTrainingRule({
      contentScope: "personal",
      generate: () => transformText({ gateway: { disallowPromptTraining: false } }),
      libraryInput: true,
    });

    expect(options).toStrictEqual({ gateway: { disallowPromptTraining: true } });
  });

  it("leaves a shared Library call's options as they are", async () => {
    const text = await runUnderPromptTrainingRule({
      contentScope: "shared",
      generate: () => transformText({ openai: { store: false } }),
      libraryInput: true,
    });

    expect(text).toStrictEqual({ openai: { store: false } });
  });

  it("filters a learner's call that a shared run started, as in a nested task", async () => {
    const options = await runUnderPromptTrainingRule({
      contentScope: "shared",
      generate: () =>
        runUnderPromptTrainingRule({
          contentScope: "personal",
          generate: () => transformText(),
          libraryInput: true,
        }),
      libraryInput: true,
    });

    expect(options).toStrictEqual({ gateway: { disallowPromptTraining: true } });
  });
});
