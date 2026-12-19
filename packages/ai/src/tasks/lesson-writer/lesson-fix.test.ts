import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerOnceWith } from "../_test-utils/answer-once-with";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { type LessonSpec } from "../lesson-spec/lesson-spec-rules";
import { fixLessonDraft } from "./lesson-fix";
import { type WrittenLesson, type WrittenScreen } from "./written-lesson-schema";
import type * as Ai from "ai";

/** Where the schema the answer follows starts, after the fix's rules. */

vi.mock("./lesson-writer.prompt.md", () => ({ default: "" }));
vi.mock("../items/item-rules/typed-question.prompt.md", () => ({ default: "" }));

vi.mock("server-only", () => ({}));

vi.mock("./lesson-fix.prompt.md", () => ({
  default: [
    "Fix the lesson.",
    "{{#shortAnswers}}",
    "Fix typed answers.",
    "{{/shortAnswers}}",
    "{{#usedSituations}}",
    "Avoid the mock's cases.",
    "{{/usedSituations}}",
    "Keep the rest.",
  ].join("\n"),
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

function explanation(text: string): WrittenScreen {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title: text,
    visual: null,
  };
}

function spec(screenCount: number): LessonSpec {
  return {
    canDo: "Do it",
    description: "An idea.",
    estimatedMinutes: 3,
    screens: Array.from({ length: screenCount }, () => ({
      activityTemplate: null,
      brief: "Explain.",
      kind: "explanation" as const,
      skills: [0],
      visual: null,
      visualKind: "none",
    })),
    skills: [
      {
        description: "Idea.",
        example: "Example.",
        hard: false,
        name: "Do it",
        topic: "It",
        useCase: "Work.",
      },
    ],
    title: "A lesson",
  };
}

const lesson: WrittenLesson = {
  screens: [explanation("One"), explanation("Two"), explanation("Three")],
  summary: { ideas: [{ label: "Idea", text: "The idea." }], shape: "hub" },
};

function fix(params: {
  screenCount: number;
  shortAnswers?: boolean;
  usedSituations?: readonly string[];
}) {
  return fixLessonDraft({
    activityTemplates: [],
    chapterTitle: "Chapter",
    country: null,
    courseTitle: "Course",
    language: "en",
    lesson,
    level: "beginner",
    model: "anthropic/claude-opus-5.5",
    problems: [{ problem: "Too long.", screen: 1, source: "check" }],
    shortAnswers: params.shortAnswers,
    spec: spec(params.screenCount),
    usedSituations: params.usedSituations,
  });
}

/** A fixed check screen 2 with `count` options, the first one right. */
function fixedCheck(count: number) {
  return {
    basis: null,
    context: null,
    image: null,
    kind: "check" as const,
    options: Array.from({ length: count }, (_, index) => ({
      isCorrect: index === 0,
      picture: null,
      reason: `Why ${index}.`,
      text: `Option ${index}`,
    })),
    question: "Which one?",
    screen: 2,
    standsAlone: true,
    visual: null,
  };
}

describe(fixLessonDraft, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("replaces only the screens it fixed and keeps the summary when none comes back", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        screens: [
          { ...explanation("Two, shorter"), screen: 2 },
          { ...explanation("Out of the plan"), screen: 9 },
        ],
        summary: null,
      }),
    );

    const { data } = await fix({ screenCount: 3 });

    expect(data.changedScreens).toStrictEqual([1]);

    expect(data.lesson).toStrictEqual({
      screens: [explanation("One"), explanation("Two, shorter"), explanation("Three")],
      summary: lesson.summary,
    });
  });

  it("keeps the explanation and summary intact when only the practice failed", async () => {
    const plan = spec(3);
    const activity = { content: "{}", kind: "activity", template: "numberLine" } as const;
    const repaired = { ...activity, content: '{"prompt":"Move the point"}' };

    plan.screens[1] = {
      activityTemplate: "numberLine",
      brief: "Move the point.",
      kind: "activity",
      skills: [0],
      visual: null,
      visualKind: "template",
    };

    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        screens: [
          { ...explanation("Look at the point"), screen: 1 },
          { ...repaired, screen: 2 },
        ],
        summary: { ideas: [{ label: "Point", text: "Use the slider." }], shape: "hub" },
      }),
    );

    const { data, userPrompt } = await fixLessonDraft({
      activityTemplates: [],
      chapterTitle: "Chapter",
      country: null,
      courseTitle: "Course",
      language: "en",
      lesson: {
        ...lesson,
        screens: [explanation("Independent fact"), activity, explanation("Another fact")],
      },
      level: "beginner",
      model: "anthropic/claude-opus-5.5",
      problems: [{ problem: "Missing fields", screen: 1, source: "check" }],
      spec: plan,
    });

    expect(userPrompt).not.toContain("Independent fact");
    expect(data.changedScreens).toStrictEqual([1]);

    expect(data.lesson).toStrictEqual({
      screens: [explanation("Independent fact"), repaired, explanation("Another fact")],
      summary: lesson.summary,
    });
  });

  it("fills a planned screen the draft left out and takes a new summary, repaired", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        screens: [{ ...explanation("Four"), screen: 4 }],
        summary: {
          ideas: [{ label: "**Clearer** idea.", text: " A clearer idea. " }],
          shape: "nested",
        },
      }),
    );

    const { data } = await fix({ screenCount: 4 });

    expect(data.changedScreens).toStrictEqual([3]);
    expect(data.lesson.screens.at(-1)).toStrictEqual(explanation("Four"));

    expect(data.lesson.summary).toStrictEqual({
      ideas: [{ label: "Clearer idea", text: "A clearer idea." }],
      shape: "hub",
    });
  });

  it("asks for typed answers only for a lesson whose learners' exams ask written answers", async () => {
    vi.mocked(generateText).mockResolvedValue(
      createGenerateTextResult({ screens: [], summary: null }),
    );

    const [picked, written] = await Promise.all([
      fix({ screenCount: 3 }),
      fix({ screenCount: 3, shortAnswers: true }),
    ]);

    expect(picked.systemPrompt).not.toContain('"const":"typedAnswer"');
    expect(written.systemPrompt).toContain('"const":"typedAnswer"');
  });

  it("drops a check's extra wrong option instead of failing the fix", async () => {
    await answerOnceWith({ screens: [fixedCheck(6)], summary: null });

    const { data } = await fix({ screenCount: 3 });
    const { screen: _number, ...fixed } = fixedCheck(5);

    expect(data.lesson.screens[1]).toStrictEqual(fixed);
  });
});
