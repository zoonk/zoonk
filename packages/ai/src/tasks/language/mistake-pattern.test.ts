import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { findMistakePattern } from "./mistake-pattern";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./mistake-pattern.prompt.md", () => ({
  default:
    "Drill in {{TARGET_LANGUAGE}}.{{#bilingual}} Bilingual: {{LEARNER_LANGUAGE}}.{{/bilingual}}{{#sameLanguage}} SameLanguage.{{/sameLanguage}}",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const mistake = {
  answer: "for",
  correctAnswer: "since",
  format: "fillBlank",
  question: "___ 2019",
};

const PATTERN = {
  contrast: [{ example: "since 2019", label: "since + a starting point" }],
  drill: [
    {
      answer: "since",
      feedback: "Use since with a starting point.",
      options: ["since", "for"],
      sentence: "I've lived here ___ 2019.",
    },
  ],
  kind: "pattern",
  mistakeNumbers: [1, 2],
  rule: "Use since with when it started.",
  title: "Since and for",
};

async function readSchema(): Promise<string> {
  const [options] = vi.mocked(generateText).mock.calls.at(-1) ?? [];
  const format = await options?.output?.responseFormat;
  return JSON.stringify(format?.type === "json" ? format.schema : null);
}

describe(findMistakePattern, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(PATTERN));
  });

  it("asks a learner reading the language they learn for drills without a translation", async () => {
    const { data, systemPrompt } = await findMistakePattern({
      learnerLanguage: "en",
      mistakes: [mistake, mistake],
      targetLanguage: "en",
    });

    await expect(readSchema()).resolves.not.toContain('"translation"');
    expect(systemPrompt).toContain("SameLanguage.");
    expect(systemPrompt).not.toContain("Bilingual:");
    expect(data.drill).toStrictEqual([{ ...PATTERN.drill[0], translation: "" }]);
  });

  it("asks a learner reading another language for each drill's translation", async () => {
    const { systemPrompt } = await findMistakePattern({
      learnerLanguage: "pt",
      mistakes: [mistake, mistake],
      targetLanguage: "en",
    });

    await expect(readSchema()).resolves.toContain('"translation"');
    expect(systemPrompt).toContain("Bilingual:");
    expect(systemPrompt).toContain("Português");
    expect(systemPrompt).not.toContain("SameLanguage.");
  });
});
