import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { getModelFamily } from "../../_utils/model-family";
import { type CallReuse } from "../../provider-options";
import { answerOnceWith } from "../_test-utils/answer-once-with";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { type LessonScreen, type LessonSpec } from "../lesson-spec/lesson-spec-rules";
import { getLessonCheckModels } from "../quality/lesson-check-models";
import { formatLessonPlan } from "./format-lesson-plan";
import { getLessonWriterModel, writeLessonDraft } from "./lesson-writer";
import { getWrittenKinds } from "./written-lesson-schema";
import type * as Ai from "ai";

/** Where the schema the answer follows starts, after the writer's rules. */
const OUTPUT_FORMAT = "\n\n# Output format";

function outputRules(systemPrompt: string) {
  return systemPrompt.split(OUTPUT_FORMAT)[1];
}

vi.mock("server-only", () => ({}));

vi.mock("./lesson-writer.prompt.md", () => ({
  default: [
    "Write the lesson.",
    "{{#spotAiMistake}}",
    "Write the AI's mistake.",
    "{{/spotAiMistake}}",
    "{{#material}}",
    "Write it from the material.",
    "{{/material}}",
    "{{#sources}}",
    "Write it from the sources.",
    "{{/sources}}",
    "{{#exams}}",
    "Write it for the exams.",
    "{{/exams}}",
    "Keep it under {{SCREEN_CHARACTERS}} characters.",
    "{{#novice}}",
    "Show it before asking.",
    "{{/novice}}",
    "{{#newcomer}}",
    "Keep options short.",
    "{{/newcomer}}",
    "{{#setup}}",
    "Write the setup.",
    "{{/setup}}",
    "{{#shortAnswers}}",
    "Write typed answers.",
    "{{/shortAnswers}}",
    "{{#usedSituations}}",
    "Avoid the mock's cases.",
    "{{/usedSituations}}",
    "Check it.",
  ].join("\n"),
}));

vi.mock("../items/item-rules/typed-question.prompt.md", () => ({ default: "- One clear ask.\n" }));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

function screen(kind: LessonScreen["kind"], activityTemplate: string | null = null): LessonScreen {
  return { activityTemplate, brief: kind, kind, skills: [0], visual: null, visualKind: "none" };
}

function spec(screens: LessonScreen[]): LessonSpec {
  return {
    canDo: "Read a temperature below zero",
    description: "Temperatures below zero.",
    estimatedMinutes: 4,
    screens,
    skills: [
      {
        description: "Below zero, a bigger number is colder.",
        example: "−5 °C is colder than −2 °C.",
        hard: false,
        name: "Read temperatures below zero",
        topic: "Temperature",
        useCase: "A winter forecast",
      },
    ],
    title: "Temperatures below zero",
  };
}

function option(text: string, isCorrect: boolean) {
  return { isCorrect, reason: "Why.", text };
}

const OPUS = "anthropic/claude-opus-5.5";
const TERRA = "openai/gpt-6.1-terra";
const NEON = "google/gemini-4-neon";
const REUSES: CallReuse[] = ["bounded", "library", "personal"];

describe(getLessonWriterModel, () => {
  it("writes lessons other learners read with Opus and a learner's own with Terra", () => {
    expect(REUSES.map((reuse) => getLessonWriterModel({ reuse }))).toStrictEqual([
      OPUS,
      OPUS,
      TERRA,
    ]);
  });

  it("gives every writer the chain may serve a reviewer from another family", () => {
    for (const reuse of REUSES) {
      for (const writerModel of [getLessonWriterModel({ reuse }), OPUS, TERRA, NEON]) {
        const { model } = getLessonCheckModels({ writerModel });

        expect(getModelFamily(model)).not.toBe(getModelFamily(writerModel));
      }
    }
  });
});

const EMPTY_MAP = { ideas: [], shape: "hub" };

describe(getWrittenKinds, () => {
  it.each([false, true])(
    "writes a templated application as an activity with shortAnswers=%s",
    (shortAnswers) => {
      const application = screen("application", "numberLine");

      expect(getWrittenKinds({ ...application, shortAnswers })).toStrictEqual(["activity"]);
    },
  );

  it("keeps the written check kinds for an ordinary application", () => {
    const application = screen("application");

    expect(getWrittenKinds({ ...application, shortAnswers: false })).toStrictEqual([
      "check",
      "mathCheck",
    ]);

    expect(getWrittenKinds({ ...application, shortAnswers: true })).toStrictEqual([
      "check",
      "mathCheck",
      "typedAnswer",
    ]);
  });
});

describe(formatLessonPlan, () => {
  it("gives the writer the application activity and its schema", () => {
    const plan = formatLessonPlan({
      activityTemplates: [
        {
          description: "Place a number on the line.",
          id: "numberLine",
          schema: '{"type":"object"}',
        },
      ],
      chapterTitle: "Temperature",
      country: null,
      courseTitle: "Weather",
      language: "en",
      level: "beginner",
      spec: spec([{ ...screen("application", "numberLine"), visualKind: "template" }]),
    });

    expect(plan).toContain("application, written as: activity\n");
    expect(plan).toContain("Activity template: numberLine");
    expect(plan).not.toContain("Explore template:");
    expect(plan).toContain('JSON schema of the activity content: {"type":"object"}');
  });
});

describe(writeLessonDraft, () => {
  it("keeps only its own variants' rules, in place, and the date only for setup", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ screens: [], summary: EMPTY_MAP }),
    );

    const params = {
      activityTemplates: [],
      chapterTitle: "Temperature",
      country: null,
      courseTitle: "Weather",
      language: "en",
      level: "intermediate",
      spec: spec([screen("hook"), screen("explanation"), screen("application")]),
    } satisfies Parameters<typeof writeLessonDraft>[0];

    const findError = spec([screen("hook"), screen("activity", "findError")]);
    const exams = [{ name: "ENEM", style: "Multiple choice with a text." }];

    const usedSituations = ["Ana splits a bill.", "A shop raises prices twice."];

    const [
      regular,
      beginner,
      beginnerExam,
      spotAi,
      material,
      sources,
      exam,
      setup,
      written,
      noneUsed,
      used,
    ] = await Promise.all([
      writeLessonDraft(params),
      writeLessonDraft({ ...params, level: "beginner" }),
      writeLessonDraft({ ...params, exams, level: "beginner" }),
      writeLessonDraft({ ...params, spec: findError }),
      writeLessonDraft({ ...params, exams: [], material: "<page>Slides</page>" }),
      writeLessonDraft({ ...params, sources: "<page>Law</page>" }),
      writeLessonDraft({ ...params, exams }),
      writeLessonDraft({ ...params, setup: true }),
      writeLessonDraft({ ...params, shortAnswers: true }),
      writeLessonDraft({ ...params, usedSituations: [] }),
      writeLessonDraft({ ...params, usedSituations }),
    ]);

    expect(regular.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nKeep it under 250 characters.\nCheck it.",
    );

    expect(beginner.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nKeep it under 250 characters.\nShow it before asking.\nKeep options short.\nCheck it.",
    );

    expect(beginnerExam.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nWrite it for the exams.\nKeep it under 250 characters.\nShow it before asking.\nCheck it.",
    );

    expect(spotAi.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nWrite the AI's mistake.\nKeep it under 250 characters.\nCheck it.",
    );

    expect(material.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nWrite it from the material.\nKeep it under 250 characters.\nCheck it.",
    );

    expect(sources.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nWrite it from the sources.\nKeep it under 250 characters.\nCheck it.",
    );

    expect(exam.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nWrite it for the exams.\nKeep it under 250 characters.\nCheck it.",
    );

    expect(setup.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nKeep it under 250 characters.\nWrite the setup.\nCheck it.",
    );

    expect(written.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nKeep it under 250 characters.\nWrite typed answers.\nCheck it.",
    );

    expect(used.systemPrompt.split(OUTPUT_FORMAT)[0]).toBe(
      "Write the lesson.\nKeep it under 250 characters.\nAvoid the mock's cases.\nCheck it.",
    );

    expect([noneUsed.systemPrompt, noneUsed.userPrompt]).toStrictEqual([
      regular.systemPrompt,
      regular.userPrompt,
    ]);

    expect(used.userPrompt).toContain(
      "\nCHAPTER_LESSONS: none\nUSED_SITUATIONS:\n  - Ana splits a bill.\n  - A shop raises prices twice.\n\nSKILLS:",
    );

    expect(regular.userPrompt).not.toContain("USED_SITUATIONS");

    // The schema travels in the system prompt, since no provider but OpenAI takes it as a grammar.
    expect(regular.systemPrompt).toContain('"const":"hookGuess"');

    expect(regular.userPrompt).toContain("\nMONEY: $2,400.00 or $2,400\n");
    expect(regular.userPrompt).not.toContain("TODAY");
    expect(setup.userPrompt).toMatch(/\nTODAY: \d{4}-\d{2}-\d{2}\n/u);

    // Every lesson opens on its story's moment; the guess comes later.
    expect(regular.userPrompt).toContain("1. hook, written as: hookText\n");
    expect(beginnerExam.userPrompt).toContain("1. hook, written as: hookText\n");

    // Only learners whose exams ask written answers may get the application as a typed answer.
    expect(regular.userPrompt).toContain("3. application, written as: check or mathCheck\n");

    expect(written.userPrompt).toContain(
      "3. application, written as: check or mathCheck or typedAnswer\n",
    );
  });

  it("asks for a chart drawn from a table only with DATA and a typed answer only for short answers", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ screens: [], summary: EMPTY_MAP }),
    );

    const params = {
      activityTemplates: [],
      chapterTitle: "Temperature",
      country: null,
      courseTitle: "Weather",
      language: "en",
      level: "intermediate",
      spec: spec([screen("hook"), screen("explanation"), screen("application")]),
    } satisfies Parameters<typeof writeLessonDraft>[0];

    const table = {
      geography: "Brazil",
      id: "t1",
      language: "pt",
      measure: "Mean temperature",
      observations: [
        { column: null, id: "c1", printed: "20", row: "2020", status: "value", value: 20 },
        { column: null, id: "c2", printed: "21", row: "2021", status: "value", value: 21 },
      ],
      period: "2020-2021",
      population: null,
      publication: "Annual climate",
      publisher: "INMET",
      sourceHash: "hash",
      sourceId: "source",
      title: "Mean temperature by year",
      unit: "°C",
      url: "https://example.gov/table",
    } satisfies NonNullable<Parameters<typeof writeLessonDraft>[0]["data"]>[number];

    const [plain, withData, written] = await Promise.all([
      writeLessonDraft(params),
      writeLessonDraft({ ...params, data: [table] }),
      writeLessonDraft({ ...params, shortAnswers: true }),
    ]);

    expect(outputRules(plain.systemPrompt)).not.toContain('"observations"');
    expect(outputRules(plain.systemPrompt)).not.toContain('"const":"typedAnswer"');
    expect(outputRules(withData.systemPrompt)).toContain('"observations"');
    expect(outputRules(written.systemPrompt)).toContain('"const":"typedAnswer"');
  });

  it("falls back to the chain's other models, each from another family", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ screens: [], summary: EMPTY_MAP }),
    );

    const params = {
      activityTemplates: [],
      chapterTitle: "Temperature",
      country: null,
      courseTitle: "Weather",
      language: "en",
      level: "beginner",
      spec: spec([screen("hook"), screen("check")]),
    } satisfies Parameters<typeof writeLessonDraft>[0];

    await writeLessonDraft({ ...params, model: "anthropic/claude-opus-5.5" });
    const opus = vi.mocked(generateText).mock.lastCall?.[0].providerOptions?.gateway;

    await writeLessonDraft(params);
    const terra = vi.mocked(generateText).mock.lastCall?.[0].providerOptions?.gateway;

    expect(opus).toMatchObject({ models: ["openai/gpt-6.1-terra", "google/gemini-4-neon"] });

    expect(terra).toMatchObject({ models: ["anthropic/claude-opus-5.5", "google/gemini-4-neon"] });
  });

  it("reads a key the model left out as null when null is all it could hold", async () => {
    // Opus 5.5 rewrote a held-back lesson (9 Oct 2026) without strict decoding and left out
    // `picture`; no model writes the lesson under strict decoding now.
    const draft = {
      screens: [
        {
          context: null,
          image: null,
          kind: "check",
          options: [option("White", true), option("Purple", false)],
          question: "What color are the pp seedling's flowers?",
          standsAlone: true,
          visual: null,
        },
      ],
      summary: {
        ideas: [{ label: "Recessive alleles", text: "Two recessive alleles show their color." }],
        shape: "hub",
      },
    };

    await answerOnceWith(draft);

    const { data } = await writeLessonDraft({
      activityTemplates: [],
      chapterTitle: "Heredity",
      country: null,
      courseTitle: "Biology",
      language: "en",
      level: "beginner",
      spec: spec([screen("check")]),
    });

    expect(data.screens[0]).toMatchObject({ options: [{ picture: null }, { picture: null }] });
  });

  it("keeps a long alt as written and drops a guess's extra wrong option instead of failing", async () => {
    const alt = "word ".repeat(40).trim();

    await answerOnceWith({
      screens: [
        {
          image: { alt, prompt: "A pressure sensor on a pipe." },
          kind: "hookGuess",
          options: [
            { isCorrect: false, text: "A" },
            { isCorrect: true, text: "B" },
            { isCorrect: false, text: "C" },
            { isCorrect: false, text: "D" },
            { isCorrect: false, text: "E" },
          ],
          question: "Which reading do you trust?",
          reveal: "B, because it was calibrated.",
          visual: null,
        },
      ],
      summary: EMPTY_MAP,
    });

    const { data } = await writeLessonDraft({
      activityTemplates: [],
      chapterTitle: "Sensors",
      country: null,
      courseTitle: "Instrumentation",
      language: "en",
      level: "intermediate",
      spec: spec([screen("hook")]),
    });

    expect(data.screens[0]).toMatchObject({
      image: { alt },
      options: [{ text: "A" }, { text: "B" }, { text: "C" }, { text: "D" }],
    });
  });
});
