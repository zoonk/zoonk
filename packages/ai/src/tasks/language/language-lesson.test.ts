import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { generateLanguageLesson, generateLanguageLessonActivities } from "./language-lesson";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./language-lesson.prompt.md", () => ({
  default:
    "Respell words:\n{{RESPELLING_RULES}}\nReply in {{TARGET_LANGUAGE}}, explain in {{LEARNER_LANGUAGE}}.\n{{#romanize}}Romanize.{{/romanize}}{{#twoScripts}}The app romanizes.{{/twoScripts}}",
}));

vi.mock("./respelling.prompt.md", () => ({
  default: "- Pick what a {{LEARNER_LANGUAGE}} reader says closest.\n",
}));

vi.mock("./respelling-pt.prompt.md", () => ({ default: "- Portuguese readers.\n" }));
vi.mock("./respelling-es.prompt.md", () => ({ default: "- Spanish readers.\n" }));
vi.mock("./respelling-en.prompt.md", () => ({ default: "- English readers.\n" }));

vi.mock("./language-lesson-fix.prompt.md", () => ({
  default: "Fix the problems as a {{TARGET_LANGUAGE}} teacher.",
}));

vi.mock("./language-lesson-activities.prompt.md", () => ({
  default: "Write only the table and the dialogue.",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const LESSON = {
  learnerLanguage: "pt",
  lessonDescription: "Ask about the rent.",
  lessonTitle: "The rent",
  level: "A2",
  targetLanguage: "en",
  unitCanDos: ["Rent a flat"],
  unitTitle: "Renting",
};

describe(generateLanguageLesson, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({}));
  });

  it("writes Serbian only in Cyrillic and leaves its romanization to the app", async () => {
    const serbian = await generateLanguageLesson({ ...LESSON, targetLanguage: "sr" });
    const english = await generateLanguageLesson(LESSON);

    expect(serbian.systemPrompt).toContain("Write all Sérvio in Cyrillic");
    expect(serbian.systemPrompt).toContain("The app romanizes.");
    expect(serbian.systemPrompt).not.toContain("Romanize.");
    expect(english.systemPrompt).not.toContain("Cyrillic");
    expect(english.systemPrompt).toContain("Romanize.");
  });

  it("sends fast speed to the gateway on the same writer model", async () => {
    await generateLanguageLesson({ ...LESSON, speed: "fast" });

    expect(vi.mocked(generateText).mock.calls[0]?.[0]).toMatchObject({
      model: "openai/gpt-6.1-terra",
      providerOptions: { gateway: { speed: "fast" } },
    });
  });

  it("gives every reader the shared respelling rules, with their own language's when it has some", async () => {
    const brazilian = await generateLanguageLesson(LESSON);
    const polish = await generateLanguageLesson({ ...LESSON, learnerLanguage: "pl" });

    expect(brazilian.systemPrompt).toContain(
      "- Pick what a Português Brasileiro reader says closest.\n- Portuguese readers.\nReply in",
    );

    expect(polish.systemPrompt).toContain("- Pick what a Polski reader says closest.\nReply in");
  });
});

describe(generateLanguageLessonActivities, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({}));
  });

  it("writes a published lesson's activities by the writer's own rules, from its words", async () => {
    const { systemPrompt, userPrompt } = await generateLanguageLessonActivities({
      ...LESSON,
      lesson: {
        sentences: [{ sentence: "How much is the rent?", translation: "Quanto é o aluguel?" }],
        tip: { text: "Ask with `How much is`.", title: "Asking a price" },
        words: [{ translation: "o aluguel", word: "the rent" }],
      },
    });

    expect(systemPrompt).toContain("Reply in US English, explain in Português Brasileiro.");
    expect(systemPrompt).toMatch(/Write only the table and the dialogue\.$/u);
    expect(userPrompt).toContain('"sentence": "How much is the rent?"');

    expect(vi.mocked(generateText).mock.calls[0]?.[0]).toMatchObject({
      model: "openai/gpt-6.1-terra",
    });
  });
});
