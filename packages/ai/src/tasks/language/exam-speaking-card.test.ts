import { readFileSync } from "node:fs";
import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import {
  type GenerateExamSpeakingCardParams,
  generateExamSpeakingCard,
} from "./exam-speaking-card";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./exam-speaking-card.prompt.md", () => ({
  default: readFileSync(new URL("exam-speaking-card.prompt.md", import.meta.url), "utf8"),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const script = {
  character: { name: "Ana", place: "Exam room", role: "examiner" },
  characterBrief: "Ask the candidate about their free time.",
  hints: [{ meaning: "Deixe-me pensar.", phrase: "Let me think." }],
  instructions: ["Answer the examiner's questions."],
  openingLine: "Where do you live?",
  prompts: [],
  summary: "You answer questions about yourself.",
};

function cardParams(
  stimulus: GenerateExamSpeakingCardParams["task"]["stimulus"],
): GenerateExamSpeakingCardParams {
  return {
    exam: "cambridge",
    learnerLanguage: "pt",
    level: "B2",
    paper: "Speaking",
    task: { brief: "The examiner asks.", minutes: 2, name: "Part 1", role: "examiner", stimulus },
    title: "B2 First",
  };
}

async function sentMaterialFields(): Promise<string[]> {
  const call = vi.mocked(generateText).mock.calls.at(-1)?.[0];
  const output = call?.output as { responseFormat: PromiseLike<{ schema?: unknown }> } | undefined;
  const format = await output?.responseFormat;
  const schema = format?.schema as { properties?: Record<string, unknown> } | undefined;

  return Object.keys(schema?.properties ?? {}).filter((key) =>
    ["photos", "table", "text"].includes(key),
  );
}

describe(generateExamSpeakingCard, () => {
  beforeEach(() => {
    vi.mocked(generateText).mockReset();
  });

  it("asks a topic task for no material and returns its card without any", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(script));

    const { data, systemPrompt } = await generateExamSpeakingCard(cardParams("topic"));

    await expect(sentMaterialFields()).resolves.toStrictEqual([]);
    expect(systemPrompt).not.toMatch(/`(?:photos|table|text)`/u);

    expect(data).toMatchObject({
      hintPairs: script.hints,
      hints: ["Let me think."],
      photos: [],
      table: null,
      text: null,
    });
  });

  it("asks a photo task only for its photos and keeps the first five", async () => {
    const photo = { alt: "Uma cozinha", scene: "A kitchen at noon" };

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ ...script, photos: Array.from({ length: 6 }, () => photo) }),
    );

    const { data } = await generateExamSpeakingCard(cardParams("photos"));

    await expect(sentMaterialFields()).resolves.toStrictEqual(["photos"]);
    expect(data.photos).toHaveLength(5);
    expect(data).toMatchObject({ table: null, text: null });
  });
});
