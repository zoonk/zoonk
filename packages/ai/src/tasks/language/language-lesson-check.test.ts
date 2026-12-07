import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { checkLanguageLesson } from "./language-lesson-check";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./language-lesson-check.prompt.md", () => ({
  default:
    "Find errors in {{TARGET_LANGUAGE}} for {{LEARNER_LANGUAGE}} readers.\n{{RESPELLING_RULES}}",
}));

vi.mock("./language-lesson.prompt.md", () => ({ default: "Write a lesson." }));
vi.mock("./language-lesson-fix.prompt.md", () => ({ default: "Fix it." }));
vi.mock("./language-lesson-activities.prompt.md", () => ({ default: "Add activities." }));
vi.mock("./respelling.prompt.md", () => ({ default: "- Shared rules.\n" }));
vi.mock("./respelling-pt.prompt.md", () => ({ default: "- Portuguese readers.\n" }));
vi.mock("./respelling-es.prompt.md", () => ({ default: "- Spanish readers.\n" }));
vi.mock("./respelling-en.prompt.md", () => ({ default: "- English readers.\n" }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const LESSON = {
  learnerLanguage: "pt",
  lessonDescription: "Diga como estava o tempo.",
  lessonTitle: "O tempo",
  level: "A2",
  screens: [
    { content: { word: "pioveva" }, kind: "vocabulary" },
    { content: { options: [], prompt: "chovia" }, kind: "translation" },
  ],
  targetLanguage: "it",
  unitCanDos: ["Falar do tempo"],
  unitTitle: "O tempo",
};

describe(checkLanguageLesson, () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        issues: [
          { fix: "Write “grandinava”.", problem: "“grand inava” isn't a word.", screen: 2 },
          { fix: "Fix it.", problem: "No such screen.", screen: 9 },
        ],
        respellings: [],
      }),
    );
  });

  it("has a lesson OpenAI wrote reviewed by another family, under its writer's respelling rules, and numbers its screens from 0", async () => {
    const { data, systemPrompt } = await checkLanguageLesson({
      ...LESSON,
      writerModel: "openai/gpt-6.1-terra",
    });

    expect(vi.mocked(generateText).mock.calls[0]?.[0]).toMatchObject({
      model: "anthropic/claude-opus-5.5",
      reasoning: "medium",
    });

    expect(systemPrompt).toContain("- Shared rules.\n- Portuguese readers.");
    expect(data.issues.map((issue) => issue.screen)).toStrictEqual([1, null]);
  });

  it("reports every card the reviewer found a closer respelling for", async () => {
    const card = { readAloudIpa: "pjoˈvɛva", respelling: "pio-VÉ-va", wordIpa: "pjoˈveva" };

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({
        issues: [],
        respellings: [
          { ...card, closerRespelling: "pio-VÊ-va", screen: 1 },
          { ...card, closerRespelling: null, screen: 2 },
        ],
      }),
    );

    const review = { ...LESSON, writerModel: "openai/gpt-6.1-terra" };

    const { data } = await checkLanguageLesson({
      ...review,
      screens: [
        { content: { pronunciation: "pio-VÉ-va", word: "pioveva" }, kind: "vocabulary" },
        { content: { pronunciation: "pio-VÉ-va", word: "pioveva" }, kind: "vocabulary" },
      ],
    });

    const withoutGuides = await checkLanguageLesson(review);

    expect(withoutGuides.data.issues).toStrictEqual([]);

    expect(data.issues).toStrictEqual([
      {
        fix: "Write “pio-VÊ-va”, and keep the tip in line with it.",
        problem:
          "The respelling “pio-VÉ-va” comes out as /pjoˈvɛva/ when its reader says it, but the word is /pjoˈveva/.",
        screen: 0,
      },
    ]);
  });
});
