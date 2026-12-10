import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import {
  fixLanguageLesson,
  generateLanguageLesson,
  generateLanguageLessonActivities,
} from "./language-lesson";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("./language-lesson.prompt.md", () => ({
  default:
    "Respell words:\n{{RESPELLING_RULES}}\nReply in {{TARGET_LANGUAGE}}, explain in {{LEARNER_LANGUAGE}}.\n{{#romanize}}Romanize.{{/romanize}}{{#wholeLesson}}Words rules.{{/wholeLesson}}{{#patternTable}}Table rules.{{/patternTable}}Dialogue rules.",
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
  default: "Write only {{#patternTable}}the table and {{/patternTable}}the dialogue.",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

const WRITTEN = {
  dialogue: null,
  patternTable: null,
  practice: [],
  sentences: [
    {
      distractors: ["many"],
      explanation: "Ask a price with 'how much'.",
      sentence: "How much is the rent?",
      speakingPrompt: null,
    },
  ],
  summary: [],
  tip: {
    steps: [
      {
        marks: ["How much"],
        mistake: null,
        sentence: "How much is it?",
        text: "Ask with “how much”",
      },
      { marks: ["is"], mistake: null, sentence: "How much is the rent?", text: "One thing: “is”" },
    ],
    title: "Prices",
  },
  words: [
    {
      distractors: ["the fee"],
      note: null,
      pronunciation: "RENT",
      tip: null,
      translation: "money paid to live in a home",
      word: "the rent",
    },
  ],
  writing: { answers: [], keyPoints: [], prompt: "" },
};

async function readSchema(): Promise<string> {
  const [options] = vi.mocked(generateText).mock.calls.at(-1) ?? [];
  const format = await options?.output?.responseFormat;
  return JSON.stringify(format?.type === "json" ? format.schema : null);
}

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
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(WRITTEN));
  });

  it("writes Serbian only in Cyrillic and leaves its romanization to the app", async () => {
    const serbian = await generateLanguageLesson({ ...LESSON, targetLanguage: "sr" });
    const english = await generateLanguageLesson(LESSON);

    expect(serbian.systemPrompt).toContain("Write all Sérvio in Cyrillic");
    expect(serbian.systemPrompt).not.toContain("Romanize.");
    expect(english.systemPrompt).not.toContain("Cyrillic");
  });

  it("asks for a romanization only for a language written in one non-Latin script", async () => {
    const japanese = await generateLanguageLesson({ ...LESSON, targetLanguage: "ja" });
    const japaneseSchema = await readSchema();
    const english = await generateLanguageLesson(LESSON);
    const englishSchema = await readSchema();

    expect(japanese.systemPrompt).toContain("Romanize.");
    expect(japaneseSchema).toContain('"romanization"');
    expect(english.systemPrompt).not.toContain("Romanize.");
    expect(englishSchema).not.toContain('"romanization"');
    expect(english.data.words[0]?.romanization).toBeNull();
    expect(english.data.sentences[0]?.romanization).toBeNull();
  });

  it("reads a same-language sentence as its own translation without asking for a copy", async () => {
    const { data } = await generateLanguageLesson({ ...LESSON, learnerLanguage: "en" });
    const schema = await readSchema();

    expect(schema).not.toContain('"translationDistractors"');
    expect(schema).not.toContain('"labelMeaning"');

    expect(data.sentences[0]).toMatchObject({
      translation: "How much is the rent?",
      translationDistractors: ["many"],
    });

    expect(data.tip.steps.map((step) => [step.translation, step.romanization])).toStrictEqual([
      ["How much is it?", null],
      ["How much is the rent?", null],
    ]);
  });

  it("asks a bilingual lesson for each sentence's translation and its own wrong words", async () => {
    await generateLanguageLesson(LESSON);
    const schema = await readSchema();

    expect(schema).toContain('"translationDistractors"');
    expect(schema).toContain('"labelMeaning"');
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

describe(fixLanguageLesson, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult(WRITTEN));
  });

  it("shows the lesson in the fix's own format, without what code fills in", async () => {
    const english = { ...LESSON, learnerLanguage: "en" };
    const draft = await generateLanguageLesson(english);

    const { userPrompt } = await fixLanguageLesson({
      ...english,
      lesson: draft.data,
      problems: [{ problem: "The tip is vague.", screen: null }],
      screens: [],
    });

    expect(userPrompt).toContain('"sentence": "How much is the rent?"');
    expect(userPrompt).not.toMatch(/"(?:romanization|translationDistractors)"/u);
    expect(userPrompt).toContain('"translation": "money paid to live in a home"');
  });
});

describe(generateLanguageLessonActivities, () => {
  const published = {
    ...LESSON,
    lesson: {
      sentences: [{ sentence: "How much is the rent?", translation: "Quanto é o aluguel?" }],
      tip: { text: "Ask with `How much is`.", title: "Asking a price" },
      words: [{ translation: "o aluguel", word: "the rent" }],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ dialogue: null, patternTable: null }),
    );
  });

  it("writes a published lesson's activities by the writer's rules for them, from its words", async () => {
    const { systemPrompt, userPrompt } = await generateLanguageLessonActivities({
      ...published,
      hasPatternTable: false,
    });

    expect(systemPrompt).toContain("Reply in US English, explain in Português Brasileiro.");
    expect(systemPrompt).toContain("Table rules.Dialogue rules.");
    expect(systemPrompt).not.toContain("Words rules.");
    expect(systemPrompt).toMatch(/Write only the table and the dialogue\.$/u);
    expect(userPrompt).toContain('"sentence": "How much is the rent?"');

    expect(vi.mocked(generateText).mock.calls[0]?.[0]).toMatchObject({
      model: "openai/gpt-6.1-terra",
    });
  });

  it("writes only the dialogue for a lesson that keeps its pattern table", async () => {
    vi.mocked(generateText).mockResolvedValue(createGenerateTextResult({ dialogue: null }));

    const { data, systemPrompt } = await generateLanguageLessonActivities({
      ...published,
      hasPatternTable: true,
    });

    await expect(readSchema()).resolves.not.toContain('"patternTable"');
    expect(systemPrompt).not.toContain("Table rules.");
    expect(systemPrompt).toMatch(/Write only the dialogue\.$/u);
    expect(data).toStrictEqual({ dialogue: null, patternTable: null });
  });
});
