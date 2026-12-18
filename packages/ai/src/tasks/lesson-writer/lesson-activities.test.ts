import { generateText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { type LessonSpec } from "../lesson-spec/lesson-spec-rules";
import { writeLessonActivities } from "./lesson-activities";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn() };
});

function spec(): LessonSpec {
  return {
    canDo: "Print two lines",
    description: "Statements run in order.",
    estimatedMinutes: 3,
    screens: [
      {
        activityTemplate: null,
        brief: "Two prints.",
        kind: "workedExample",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: "codeRunner",
        brief: "Fix line 2 so it prints Thanks.",
        kind: "activity",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
    ],
    skills: [
      {
        description: "Write print statements.",
        example: "print('Hi')",
        hard: true,
        name: "Print statements",
        topic: "Python",
        useCase: "A receipt.",
      },
    ],
    title: "Python statements",
  };
}

type ActivityParams = Parameters<typeof writeLessonActivities>[0];

function writeParams(problems?: ActivityParams["problems"]): ActivityParams {
  return {
    activityTemplates: [{ description: "Run and fix real code.", id: "codeRunner", schema: "{}" }],
    chapterTitle: "Basics",
    country: null,
    courseTitle: "Python",
    indexes: [1],
    language: "en",
    level: "beginner",
    problems,
    screens: [
      { content: { problem: "Print two lines." }, kind: "workedExample" },
      { content: { question: "What prints?" }, kind: "check" },
    ],
    spec: spec(),
  };
}

function write(problems?: ActivityParams["problems"]) {
  return writeLessonActivities(writeParams(problems));
}

describe(writeLessonActivities, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns only the screens it was asked for, with the template the plan names", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        screens: [
          { content: "{}", screen: 2 },
          { content: "{}", screen: 1 },
        ],
        wayBacks: [],
      }),
    );

    const { data, systemPrompt } = await write();

    expect(data).toStrictEqual([
      { index: 1, screen: { content: "{}", kind: "activity", template: "codeRunner" } },
    ]);

    expect(systemPrompt).not.toContain("`template`");
  });

  it("adds an explore to its explanation and a way back's instruction, apart from activities", async () => {
    const planned = spec();
    const decision = { ...planned.screens[1]!, kind: "decision" as const };
    const explanation = { ...planned.screens[1]!, kind: "explanation" as const };
    const wayBack = { ...planned.screens[1]!, decision: 1, kind: "wayBack" as const };

    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({
        screens: [
          { content: '{"fields":{}}', screen: 1 },
          { content: "{}", screen: 2 },
        ],
        wayBacks: [
          { instruction: "Change line 2 and compare.", screen: 3 },
          { instruction: "Not asked.", screen: 2 },
        ],
      }),
    );

    const result = await writeLessonActivities({
      ...writeParams(),
      indexes: [0, 1, 2],
      spec: { ...planned, screens: [explanation, decision, wayBack] },
    });

    expect(result.data).toStrictEqual([
      { index: 1, screen: { content: "{}", kind: "activity", template: "codeRunner" } },
    ]);

    expect(result.explores).toStrictEqual([
      { explore: { content: '{"fields":{}}', template: "codeRunner" }, index: 0 },
    ]);

    expect(result.wayBacks).toStrictEqual([
      { index: 2, instruction: "Change line 2 and compare." },
    ]);
  });

  it("tells a second try what held the first one back", async () => {
    vi.mocked(generateText).mockResolvedValueOnce(
      createGenerateTextResult({ screens: [], wayBacks: [] }),
    );

    const { data } = await write([
      { problem: "The solution prints 3.", screen: 1, source: "check" },
    ]);

    expect(data).toStrictEqual([]);
  });
});
