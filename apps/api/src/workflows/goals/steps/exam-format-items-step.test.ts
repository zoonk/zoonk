import { checkRecallOverlap } from "@zoonk/ai/tasks/items/check-recall-overlap";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { type LessonLaw, generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { pickLawArticles } from "@zoonk/ai/tasks/lesson-laws/pick-law-articles";
import { recordSourceLookup } from "@zoonk/core/library/sources/source-lookups";
import { db, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { prepareSkillExamFormatItems } from "./exam-format-items-step";

type WritingPick = Parameters<typeof prepareSkillExamFormatItems>[0]["pick"];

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

const CAREER_LAW = [
  "Art. 8º O ingresso na carreira dar-se-á por concurso público.",
  "Art. 9º Quando do ingresso, o servidor será enquadrado no padrão inicial, ressalvado o disposto no art. 39 desta lei.",
  "Art. 10. O Adicional de Qualificação será pago mensalmente.",
  "Art. 39. O servidor aprovado em concurso para outro cargo será enquadrado em grau de valor igual ou superior.",
].join("\n");

const STATEMENT: GeneratedItem = {
  context: null,
  difficulty: "medium",
  format: "trueFalse",
  image: null,
  isTrue: true,
  misconception: null,
  reason: "Art. 39 makes the exception.",
  statement: "Um servidor aprovado para outro cargo não volta ao padrão inicial.",
  visual: null,
};

/** A mock's write for a skill resting on a law looked up before, whose text may not have been found. */
async function mockOnLaw({ sourceId }: { sourceId: string | null }) {
  const law: LessonLaw = {
    country: "BR",
    language: "pt",
    name: `Lei nº 1.111/2010 ${crypto.randomUUID()} (São Paulo)`,
    officialDomains: ["al.sp.gov.br"],
    queries: [],
    searchTerms: ["plano de carreiras"],
  };

  const { country, ...lookup } = law;
  await recordSourceLookup({ source: { ...lookup, issuer: country, kind: "law" }, sourceId });

  vi.mocked(generateLessonLaws).mockResolvedValue(taskResult({ guidelines: [], laws: [law] }));
  vi.mocked(generateItems).mockResolvedValue(taskResult({ items: [STATEMENT], requests: [] }));

  const pick = await pickFor({ entry: null, format: "trueFalse", options: null, select: null });

  await prepareSkillExamFormatItems({
    mock: { ...pick.skill, earlier: [], wrongPenalty: 0 },
    pick,
    wait: "learner",
    workflowRunId: crypto.randomUUID(),
  });

  return { law, skillId: pick.skill.id };
}

describe(prepareSkillExamFormatItems, () => {
  it("writes and checks a mock's questions from its law's articles and the exceptions they name, even while a learner waits", async () => {
    const source = await sourceFixture({
      extractedText: CAREER_LAW,
      language: "pt",
      structure: { images: 0, pages: null, topic: "regulation" },
    });

    // The index's second line is "Art. 9º".
    vi.mocked(pickLawArticles).mockResolvedValue(taskResult({ articles: [2] }));

    const { skillId } = await mockOnLaw({ sourceId: source.id });

    const written = vi.mocked(generateItems).mock.calls[0]?.[0];

    expect(written?.sources).toContain("padrão inicial");
    expect(written?.sources).toContain("grau de valor igual ou superior");
    expect(written?.sources).not.toContain("Adicional de Qualificação");

    expect(solveItems).toHaveBeenCalledWith(
      expect.objectContaining({ officialText: written?.sources }),
    );

    await expect(
      db.query.items.findMany({ columns: { sourceId: true }, where: { skillId } }),
    ).resolves.toStrictEqual([{ sourceId: source.id }]);
  });

  it("tells a mock's writer and its key check which law couldn't be read", async () => {
    const { law } = await mockOnLaw({ sourceId: null });
    const unread = expect.objectContaining({ unreadLaws: [law.name] });

    expect(generateItems).toHaveBeenCalledWith(unread);
    expect(solveItems).toHaveBeenCalledWith(unread);
    expect(pickLawArticles).not.toHaveBeenCalled();
  });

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
        columns: { content: true, heldFor: true },
        where: { skillId: mock.id },
      }),
    ).resolves.toStrictEqual([
      { content: expect.objectContaining({ statement: statements[2] }), heldFor: "mock" },
    ]);
  });

  it("reserves a short answer only when the mock can mark it without a model", async () => {
    const pick = await pickFor({ entry: null, format: "multipleChoice", options: 2, select: 1 });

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
        columns: { content: true, heldFor: true },
        orderBy: { id: "asc" },
        where: { skillId: pick.skill.id },
      }),
    ).resolves.toStrictEqual([
      { content: expect.objectContaining({ acceptedAnswers: ["chloride"] }), heldFor: "mock" },
      { content: expect.objectContaining({ acceptedAnswers: ["sodium"] }), heldFor: "mock" },
    ]);
  });

  it("writes the questions its first call asked to draw in calls of their own, and stores them with the rest", async () => {
    const pick = await pickFor({ entry: null, format: "multipleChoice", options: 2, select: 1 });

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
