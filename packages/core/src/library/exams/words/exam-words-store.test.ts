import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { toKey } from "../../../view-models/syllabus/_utils/syllabus-subjects";
import { addExamWords } from "./_test-utils/add-exam-words";
import { EGE, EGE_PASS_MARK, EGE_ROW, EGE_WORDS } from "./_test-utils/ege-exam";
import { loadExamWords } from "./exam-words-store";

describe(addExamWords, () => {
  it("moves an existing goal's picks, weights, groups, mock history and result with its first words", async () => {
    const exam = { ...EGE, name: "ЕГЭ, 2" };
    const words = { ...EGE_WORDS, "ЕГЭ, 2": "EGE, 2" };
    const { id: examBlueprintId } = await examBlueprintFixture({ ...EGE_ROW, name: exam.name });
    const { id: userId } = await userFixture();

    const goal = await goalFixture({
      details: { courseWeights: { subjects: [{ name: "Алгебра", weight: 3 }] } },
      examBlueprintId,
      kind: "exam",
      language: "en",
      userId,
    });

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          {
            area: "Алгебра",
            lessons: 1,
            name: "Solve",
            round: 0,
            skillId: crypto.randomUUID(),
            topics: ["Логарифмы"],
          },
          {
            area: "Mathematical Methods",
            lessons: 1,
            name: "Use a vector",
            round: 0,
            skillId: crypto.randomUUID(),
            topics: ["Векторы"],
          },
        ],
      },
      settings: { examSubjects: ["Алгебра"] },
    });

    const ptGoal = await goalFixture({ examBlueprintId, kind: "exam", language: "pt", userId });

    const [enSession, ptSession] = await Promise.all([
      studySessionFixture({ goalId: goal.id, userId }),
      studySessionFixture({ goalId: ptGoal.id, userId }),
    ]);

    const gradedAnswer = (studySessionId: string) =>
      db
        .insert(tables.attempts)
        .values({
          answer: {
            examBlueprintId,
            itemId: crypto.randomUUID(),
            writing: { part: "Часть 1", subject: "Алгебра" },
          },
          durationMs: 1000,
          fromLesson: false,
          hour: 9,
          isCorrect: true,
          localDate: new Date("2026-12-01"),
          studySessionId,
          userId,
        })
        .returning()
        .then(foundRow);

    const [graded, gradedInPortuguese] = await Promise.all([
      gradedAnswer(enSession.id),
      gradedAnswer(ptSession.id),
    ]);

    const recording = foundRow(
      await db
        .insert(tables.itemSets)
        .values({
          content: { scriptLanguage: "ru", task: "Часть 1" },
          examBlueprintId,
          kind: "audio",
          language: "en",
          model: "test",
          promptVersion: "test",
          runId: "test",
        })
        .returning(),
    );

    const proposal = foundRow(
      await db
        .insert(tables.planChanges)
        .values({
          kind: "edit",
          payload: { operations: [{ areas: ["Алгебра"], kind: "skipAreas" }] },
          planId: plan.id,
          reason: "Skip algebra",
          status: "proposed",
        })
        .returning(),
    );

    const result = foundRow(
      await db
        .insert(tables.examResults)
        .values({
          examBlueprintId,
          examName: "ЕГЭ, 2, Профильная математика",
          goalId: goal.id,
          userId,
        })
        .returning(),
    );

    const mock = foundRow(
      await db
        .insert(tables.mockExams)
        .values({
          conditions: {},
          examBlueprintId,
          goalId: goal.id,
          result: {
            areas: [{ name: "Алгебра", part: "Часть 1", score: 3 }],
            movedTopics: ["Логарифмы"],
            points: {
              parts: [{ name: "Часть 1" }],
              unjudged: [{ name: "Часть 1" }],
              written: [{ name: "Часть 1", tasks: [{ key: "essay", name: "Алгебра" }] }],
            },
          },
          sectionStartedAt: new Date(),
          userId,
        })
        .returning(),
    );

    const running = foundRow(
      await db
        .insert(tables.mockExams)
        .values({
          conditions: {
            marking: {
              items: { "item-1": { part: "Часть 1", points: 1, wrongPenalty: 0 } },
              parts: [{ name: "Часть 1", objective: true }],
            },
            sections: [
              { itemIds: [], kind: "objective", name: "Часть 1", questions: 12, tools: "Линейка" },
            ],
            shape: { area: "Алгебра", day: null, kind: "area" },
            unpicked: ["Геометрия"],
            writtenParts: [{ name: "Часть 1", tasks: [{ key: "essay", name: "Алгебра" }] }],
          },
          examBlueprintId,
          goalId: goal.id,
          sectionStartedAt: new Date(),
          userId,
        })
        .returning(),
    );

    // The first translation can also be preparing a reading that removed a subject.
    const incoming = {
      ...exam,
      structure: { ...exam.structure, subjects: exam.structure.subjects.slice(0, 1) },
    };

    await addExamWords({ exam: incoming, examBlueprintId, language: "en", words });

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: {
        skills: [
          { area: "Algebra", topics: ["Logarithms"] },
          { area: "Geometry", topics: ["Vectors"] },
        ],
      },
      inputVersion: plan.inputVersion + 1,
      settings: { examSubjects: ["Algebra"] },
      version: plan.version,
    });

    await expect(db.query.attempts.findFirst({ where: { id: graded.id } })).resolves.toMatchObject({
      answer: { writing: { part: "Part 1", subject: "Algebra" } },
    });

    await expect(
      db.query.attempts.findFirst({ where: { id: gradedInPortuguese.id } }),
    ).resolves.toMatchObject({ answer: { writing: { part: "Часть 1", subject: "Алгебра" } } });

    await expect(
      db.query.itemSets.findFirst({ where: { id: recording.id } }),
    ).resolves.toMatchObject({ content: { scriptLanguage: "ru", task: "Part 1" } });

    await expect(
      db.query.planChanges.findFirst({ where: { id: proposal.id } }),
    ).resolves.toMatchObject({
      payload: { operations: [{ areas: ["Algebra"], kind: "skipAreas" }] },
    });

    await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { courseWeights: { subjects: [{ name: "Algebra", weight: 3 }] } },
    });

    await expect(db.query.mockExams.findFirst({ where: { id: mock.id } })).resolves.toMatchObject({
      result: {
        areas: [{ name: "Algebra", part: "Part 1", score: 3 }],
        movedTopics: ["Logarithms"],
        points: {
          parts: [{ name: "Part 1" }],
          unjudged: [{ name: "Part 1" }],
          written: [{ name: "Part 1", tasks: [{ key: "essay", name: "Algebra" }] }],
        },
      },
    });

    await expect(
      db.query.mockExams.findFirst({ where: { id: running.id } }),
    ).resolves.toMatchObject({
      conditions: {
        marking: {
          items: { "item-1": { part: "Part 1", points: 1 } },
          parts: [{ name: "Part 1", objective: true }],
        },
        sections: [{ kind: "objective", name: "Part 1", tools: "A ruler" }],
        shape: { area: "Algebra" },
        unpicked: ["Geometry"],
        writtenParts: [{ name: "Part 1", tasks: [{ key: "essay", name: "Algebra" }] }],
      },
      result: null,
    });

    await expect(
      db.query.examResults.findFirst({ where: { id: result.id } }),
    ).resolves.toMatchObject({ examName: "EGE, 2, Advanced Mathematics" });
  });

  it("moves what a learner's goal, schedule, history, questions and day stored under the exam's names", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const { id: userId } = await userFixture();
    const paper = JSON.stringify(["area", null, "Алгебра"]);

    const goal = await goalFixture({
      details: {
        courseWeights: { subjects: [{ name: "Алгебра", weight: 2 }] },
        focusTest: {
          focus: ["Алгебра"],
          summary: { suggested: [{ areas: ["Алгебра"], name: "Алгебра" }] },
        },
        knownSubjects: ["Геометрия"],
      },
      examBlueprintId,
      kind: "exam",
      language: "en",
      requestedMock: { papers: [paper], shape: { area: "Алгебра", day: null, kind: "area" } },
      userId,
    });

    const plan = await planFixture({ goalId: goal.id });

    const waiting = { examBlueprintId, goalId: goal.id, later: false, paper };

    await db
      .insert(tables.followUps)
      .values({ input: waiting, key: goal.id, kind: "prepareMockSupply", userId });

    const [applied, thread] = await Promise.all([
      db
        .insert(tables.planChanges)
        .values({
          kind: "edit",
          payload: { operations: [{ areas: ["Алгебра"], kind: "focusAreas" }] },
          planId: plan.id,
          reason: "Focus on algebra",
          status: "applied",
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.lessonQuestionThreads)
        .values({ kind: "subject", subjectGoalId: goal.id, subjectKey: toKey("Алгебра"), userId })
        .returning()
        .then(foundRow),
    ]);

    await addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS });

    await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
      details: {
        courseWeights: { subjects: [{ name: "Algebra", weight: 2 }] },
        focusTest: {
          focus: ["Algebra"],
          summary: { suggested: [{ areas: ["Algebra"], name: "Algebra" }] },
        },
        knownSubjects: ["Geometry"],
      },
      requestedMock: {
        papers: [JSON.stringify(["area", null, "Algebra"])],
        shape: { area: "Algebra" },
      },
    });

    await expect(
      db.query.followUps.findFirst({ where: { key: goal.id, kind: "prepareMockSupply" } }),
    ).resolves.toMatchObject({
      input: { ...waiting, paper: JSON.stringify(["area", null, "Algebra"]) },
      revision: 1,
    });

    await expect(
      db.query.planChanges.findFirst({ where: { id: applied.id } }),
    ).resolves.toMatchObject({ payload: { operations: [{ areas: ["Algebra"] }] } });

    await expect(
      db.query.lessonQuestionThreads.findFirst({ where: { id: thread.id } }),
    ).resolves.toMatchObject({ subjectKey: toKey("Algebra") });
  });

  it("leaves a subject's thread under its old key when the learner has one under the new key", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const { id: userId } = await userFixture();
    const goal = await goalFixture({ examBlueprintId, kind: "exam", language: "en", userId });

    const thread = (subject: string) =>
      db
        .insert(tables.lessonQuestionThreads)
        .values({ kind: "subject", subjectGoalId: goal.id, subjectKey: toKey(subject), userId })
        .returning()
        .then(foundRow);

    const [kept, already, renamed] = await Promise.all([
      thread("Алгебра"),
      thread("Algebra"),
      thread("Геометрия"),
    ]);

    await addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS });

    await expect(
      db.query.lessonQuestionThreads.findMany({
        columns: { id: true, subjectKey: true },
        where: { id: { in: [kept.id, already.id, renamed.id] } },
      }),
    ).resolves.toStrictEqual(
      expect.arrayContaining([
        { id: kept.id, subjectKey: toKey("Алгебра") },
        { id: already.id, subjectKey: toKey("Algebra") },
        { id: renamed.id, subjectKey: toKey("Geometry") },
      ]),
    );
  });

  it.each([
    Object.fromEntries(Object.keys(EGE_WORDS).map((text) => [text, text])),
    { [EGE_PASS_MARK]: "Minimum score: 72 out of 100 (27 last year)" },
  ])("refuses unsupported wording before any plan can read it", async (words) => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);

    await expect(
      addExamWords({ exam: EGE, examBlueprintId, language: "en", words }),
    ).rejects.toThrow();

    await expect(loadExamWords({ examBlueprintId, language: "en" })).resolves.toStrictEqual({});
  });

  it("keeps the wording a text already has, and adds the ones it lacked", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en-US" };

    await addExamWords({ ...key, words: { Алгебра: "Algebra" } });

    const merged = await addExamWords({
      ...key,
      words: { Алгебра: "Algebra and analysis", Геометрия: "Geometry" },
    });

    expect(merged).toStrictEqual({ Алгебра: "Algebra", Геометрия: "Geometry" });

    await expect(loadExamWords({ examBlueprintId, language: "en" })).resolves.toStrictEqual(merged);
    await expect(loadExamWords({ examBlueprintId, language: "pt" })).resolves.toStrictEqual({});
  });

  it("gives two runs that word the same text at once the same wording", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en" };

    await Promise.all(
      ["Algebra", "Algebra I", "Algebra II"].map((wording) =>
        addExamWords({ ...key, words: { Алгебра: wording } }),
      ),
    );

    const [rows, kept] = await Promise.all([
      db.$count(
        tables.examBlueprintWords,
        eq(tables.examBlueprintWords.examBlueprintId, examBlueprintId),
      ),
      loadExamWords({ examBlueprintId, language: "en" }),
    ]);

    expect(rows).toBe(1);
    expect(["Algebra", "Algebra I", "Algebra II"]).toContain(kept["Алгебра"]);
  });

  it("saves nothing of a batch that would make two of the exam's names one", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);
    const key = { exam: EGE, examBlueprintId, language: "en" };

    await addExamWords({ ...key, words: { Алгебра: "Algebra" } });

    await expect(
      addExamWords({ ...key, words: { Векторы: "Vectors", Геометрия: "Algebra" } }),
    ).rejects.toThrow("would be taken for another");

    await expect(loadExamWords({ examBlueprintId, language: "en" })).resolves.toStrictEqual({
      Алгебра: "Algebra",
    });
  });

  it("still adds words to an exam whose kept wording already made two names one", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture(EGE_ROW);

    await db
      .insert(tables.examBlueprintWords)
      .values({ examBlueprintId, language: "en", words: { Алгебра: "Maths", Геометрия: "Maths" } });

    await expect(
      addExamWords({ exam: EGE, examBlueprintId, language: "en", words: EGE_WORDS }),
    ).resolves.toMatchObject({ Алгебра: "Maths", Векторы: "Vectors", Геометрия: "Maths" });
  });
});
