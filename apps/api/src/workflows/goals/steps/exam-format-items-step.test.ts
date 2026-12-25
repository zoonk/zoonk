import { checkRecallOverlap } from "@zoonk/ai/tasks/items/check-recall-overlap";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { db, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { prepareSkillExamFormatItems } from "./exam-format-items-step";

type WritingPick = Parameters<typeof prepareSkillExamFormatItems>[0]["pick"];

async function pickFor(answerFormat: WritingPick["answerFormat"]): Promise<WritingPick> {
  const skill = await skillFixture({ name: `History ${crypto.randomUUID()}` });

  return {
    answerFormat,
    skill: {
      audience: null,
      country: null,
      description: skill.description,
      exam: null,
      id: skill.id,
      language: skill.language,
      level: null,
      name: skill.name,
      ownerId: null,
      targetLanguage: null,
      usedSituations: [],
      visibility: "public",
    },
    style: null,
  };
}

describe(prepareSkillExamFormatItems, () => {
  it("writes a skill's exam questions from the guideline its lesson reads, with no call to name it", async () => {
    const statement: GeneratedItem = {
      context: null,
      difficulty: "medium",
      format: "trueFalse",
      image: null,
      isTrue: true,
      misconception: null,
      reason: "Confirmation by hCG is enough.",
      statement: "A loss confirmed only by hCG counts toward recurrent pregnancy loss.",
      visual: null,
    };

    vi.mocked(generateItems).mockResolvedValue(taskResult({ items: [statement], requests: [] }));

    const [pick, lesson, guideline] = await Promise.all([
      pickFor({ entry: null, format: "trueFalse", options: null, select: null }),
      libraryLessonFixture({ language: "en" }),
      sourceFixture({
        extractedText:
          "Definition. Recurrent pregnancy loss is two pregnancy losses confirmed by hCG; ultrasound is not required.",
        language: "en",
        structure: { images: 0, pages: null, topic: "guideline" },
      }),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: pick.skill.id }),
      db
        .insert(tables.lessonSources)
        .values({
          articles: [],
          lessonId: lesson.id,
          searchTerms: ["recurrent pregnancy loss definition"],
          sourceId: guideline.id,
        }),
    ]);

    await prepareSkillExamFormatItems({ pick, wait: "soon", workflowRunId: crypto.randomUUID() });

    expect(generateItems).toHaveBeenCalledWith(
      expect.objectContaining({ sources: expect.stringContaining("ultrasound is not required") }),
    );

    expect(generateLessonLaws).not.toHaveBeenCalled();

    const stored = await db.query.items.findMany({ where: { skillId: pick.skill.id } });

    expect(stored.length).toBeGreaterThan(0);
    expect(stored.every((item) => item.sourceId === guideline.id)).toBe(true);
  });

  it("remembers a skill the writer found no number to work out in, and only for numbers", async () => {
    vi.mocked(generateItems).mockResolvedValue(taskResult({ items: [], requests: [] }));

    const [numeric, severalPicks] = await Promise.all([
      pickFor({
        entry: { kind: "integer", places: null },
        format: "numeric",
        options: null,
        select: null,
      }),
      pickFor({ entry: null, format: "multipleChoice", options: null, select: "all" }),
    ]);

    await Promise.all(
      [numeric, severalPicks].map((pick) =>
        prepareSkillExamFormatItems({ pick, workflowRunId: crypto.randomUUID() }),
      ),
    );

    const skills = await db.query.skills.findMany({
      where: { id: { in: [numeric.skill.id, severalPicks.skill.id] } },
    });

    expect(skills.find((skill) => skill.id === numeric.skill.id)?.isQuantitative).toBe(false);
    expect(skills.find((skill) => skill.id === severalPicks.skill.id)?.isQuantitative).toBeNull();
  });

  it("stores only new mock questions after blind solving and checking recall against the full earlier question", async () => {
    const [pick, blueprint] = await Promise.all([
      pickFor({ entry: null, format: "multipleChoice", options: 2, select: 1 }),
      examBlueprintFixture(),
    ]);

    const earlier = [{ answer: "true", question: "The original claim." }];

    const mock = {
      ...pick.skill,
      earlier,
      exam: {
        blueprintId: blueprint.id,
        name: "Audit — Cebraspe",
        optionCount: null,
        pastQuestions: ["A released question."],
        style: "Judge each claim under the official rules.",
      },
      wrongPenalty: 1,
    };

    const statements = [
      "The original CLAIM!",
      "A rewording of the original claim.",
      "The accounts balance after reversal.",
    ];

    const items = statements.map((statement): GeneratedItem => ({
      context: null,
      difficulty: "medium",
      format: "trueFalse",
      image: null,
      isTrue: true,
      misconception: null,
      reason: "The reversal offsets the debit.",
      statement,
      visual: null,
    }));

    vi.mocked(generateItems).mockResolvedValue(taskResult({ items, requests: [] }));

    vi.mocked(checkRecallOverlap).mockResolvedValue(
      taskResult({ repeats: [{ candidate: 0, earlier: 0, reason: "The same assertion." }] }),
    );

    const written = await prepareSkillExamFormatItems({
      mock,
      pick: {
        answerFormat: { entry: null, format: "trueFalse", options: null, select: null },
        skill: mock,
        style: "True or false",
      },
      workflowRunId: crypto.randomUUID(),
    });

    expect(generateItems).toHaveBeenCalledWith(
      expect.objectContaining({
        examFormat: expect.objectContaining({
          name: mock.exam.name,
          pastQuestions: mock.exam.pastQuestions,
          style: expect.stringContaining(mock.exam.style),
          wrongPenalty: 1,
        }),
        purpose: "mock",
      }),
    );

    expect(checkRecallOverlap).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ candidates: items.slice(1), earlier }),
    );

    expect(written).toBe(1);

    await expect(
      db.query.items.findMany({
        columns: { content: true, mockOnly: true },
        where: { skillId: mock.id },
      }),
    ).resolves.toStrictEqual([
      { content: expect.objectContaining({ statement: statements[2] }), mockOnly: true },
    ]);
  });

  it("reserves a short answer only when the mock can mark it without a model", async () => {
    const pick = await pickFor({ entry: null, format: "multipleChoice", options: 2, select: 1 });

    const typed = {
      acceptedAnswers: ["chloride"],
      context: null,
      difficulty: "medium",
      format: "typed",
      image: null,
      keyPoints: ["Names chloride."],
      question: "Which ion has charge -1?",
      sampleAnswer: "Chloride",
      visual: null,
    } satisfies GeneratedItem;

    vi.mocked(generateItems).mockResolvedValue(
      taskResult({
        items: [
          typed,
          {
            ...typed,
            acceptedAnswers: ["sodium"],
            keyPoints: ["Names sodium."],
            question: "Which ion has charge +1?",
            sampleAnswer: "Sodium",
          },
          { ...typed, acceptedAnswers: [], question: "Explain how ions form." },
        ],
        requests: [],
      }),
    );

    const written = await prepareSkillExamFormatItems({
      mock: { ...pick.skill, earlier: [], wrongPenalty: 0 },
      pick: {
        ...pick,
        answerFormat: { entry: null, format: "typed", options: null, select: null },
      },
      workflowRunId: crypto.randomUUID(),
    });

    expect(written).toBe(2);
    expect(checkRecallOverlap).not.toHaveBeenCalled();

    await expect(
      db.query.items.findMany({
        columns: { content: true, mockOnly: true },
        orderBy: { id: "asc" },
        where: { skillId: pick.skill.id },
      }),
    ).resolves.toStrictEqual([
      { content: expect.objectContaining({ acceptedAnswers: ["chloride"] }), mockOnly: true },
      { content: expect.objectContaining({ acceptedAnswers: ["sodium"] }), mockOnly: true },
    ]);
  });

  it("writes the questions its first call asked to draw in calls of their own, and stores them with the rest", async () => {
    const pick = await pickFor({ entry: null, format: "multipleChoice", options: 2, select: 1 });

    const typed = {
      acceptedAnswers: ["chloride"],
      context: null,
      difficulty: "medium",
      format: "typed",
      image: null,
      keyPoints: ["Names chloride."],
      question: "Which ion has charge -1?",
      sampleAnswer: "Chloride",
      visual: null,
    } satisfies GeneratedItem;

    const chart = {
      axisStart: null,
      categories: ["Jan", "Feb"],
      categoryLabel: "Month",
      chart: "bar" as const,
      kind: "chart" as const,
      series: [{ name: "Sales", values: [300, 500] }],
      title: "A bakery's sales",
      unit: null,
      valueLabel: "Loaves",
    };

    const timeline = {
      events: [
        { date: "1984", detail: null, label: "Diretas Já" },
        { date: "1988", detail: null, label: "New Constitution" },
      ],
      kind: "timeline" as const,
      title: "Redemocratization",
    };

    const drawn = (visual: typeof chart | typeof timeline, answer: string) => ({
      ...typed,
      acceptedAnswers: [answer],
      keyPoints: [`Reads ${answer} from the drawing.`],
      question: "What does the drawing show first?",
      sampleAnswer: answer,
      visual,
    });

    vi.mocked(generateItems).mockImplementation(async ({ drawing }) => {
      if (drawing?.family === "chart") {
        return taskResult({ items: [drawn(chart, "February")], requests: [] });
      }

      if (drawing?.family === "timeline") {
        return taskResult({ items: [drawn(timeline, "1984")], requests: [] });
      }

      return taskResult({
        items: [typed],
        requests: [
          { kind: "chart", reading: "The month with more sales" },
          { kind: "timeline", reading: "What came first" },
        ],
      });
    });

    const written = await prepareSkillExamFormatItems({
      pick: {
        ...pick,
        answerFormat: { entry: null, format: "typed", options: null, select: null },
      },
      workflowRunId: crypto.randomUUID(),
    });

    expect(generateItems).toHaveBeenCalledWith(
      expect.objectContaining({
        count: 1,
        drawing: { family: "chart", readings: ["The month with more sales"] },
      }),
    );

    expect(written).toBe(3);

    const stored = await db.query.items.findMany({
      columns: { content: true },
      where: { skillId: pick.skill.id },
    });

    expect(stored.map(({ content }) => content)).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ acceptedAnswers: ["chloride"], visual: null }),
        expect.objectContaining({ visual: expect.objectContaining({ kind: "chart" }) }),
        expect.objectContaining({ visual: expect.objectContaining({ kind: "timeline" }) }),
      ]),
    );
  });
});
