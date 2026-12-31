import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mergeSkills } from "../../_test-utils/merge-skills";
import { mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { CGU } from "../../exams/mocks/_test-utils/cgu-written";
import { listCurrentUserGoalPaths } from "../../goals/list-current-user-goals";
import { placementItemBank } from "../../learner/_test-utils/placement-tap-items";
import { blueprintStructure } from "../../library/exams/_test-utils/exam-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../../library/exams/empty-blueprint-content";
import { EGE_ROW, EGE_WORDS } from "../../library/exams/words/_test-utils/ege-exam";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { createGoalPath } from "../../plans/create-goal-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { getPathGoalPreparation } from "../../preparation/get-goal-preparation";
import { getPathSyllabusView } from "./get-syllabus-view";

const citation = { passage: "Conteúdo programático", sourceId: "notice" };

const QUALIFYING_P2 = {
  adaptive: false,
  citations: [],
  order: null,
  scoring: {
    description: "",
    method: "raw" as const,
    parts: [
      {
        citation,
        maxPoints: null,
        minimum: { unit: "percent" as const, value: 30 },
        name: "Conhecimentos específicos (P2)",
        qualifying: true,
        questions: null,
      },
    ],
  },
  sections: [],
  timeLimitMinutes: null,
  totalQuestions: null,
};

function noticeStructure(mock: typeof QUALIFYING_P2 | null = null) {
  return blueprintStructure({
    mock,
    subjects: [
      {
        citation,
        group: "Conhecimentos básicos (P1)",
        name: "Língua Portuguesa",
        questions: 30,
        topics: ["Ortografia", "Coesão textual"],
        weight: null,
      },
      {
        citation,
        group: "Conhecimentos específicos (P2)",
        name: "Noções de Direito Constitucional e de Regimento Interno da Câmara dos Deputados",
        questions: 10,
        topics: ["Princípios fundamentais"],
        weight: null,
      },
    ],
  });
}

async function signedInExamLearner({
  mock = null,
  topics,
}: {
  mock?: typeof QUALIFYING_P2 | null;
  topics: boolean;
}) {
  const user = await userFixture();

  const [blueprint, portugueseCourse, lawCourse, orthography, cohesion, principles, lesson] =
    await Promise.all([
      examBlueprintFixture({
        edition: {
          ...EMPTY_BLUEPRINT_CONTENT.edition,
          noticeUrl: "https://example.com/edital.pdf",
          year: 2026,
        },
        structure: noticeStructure(mock),
      }),
      courseFixture({ imageUrl: "https://example.com/pt.webp", title: "Língua Portuguesa" }),
      courseFixture({ imageUrl: "https://example.com/dc.webp", title: "Direito Constitucional" }),
      skillFixture({ name: "Aplicar a ortografia" }),
      skillFixture({ name: "Analisar a coesão" }),
      skillFixture({ name: "Aplicar os princípios" }),
      libraryLessonFixture({ title: "Coesão sem skill no item" }),
    ]);

  const [goal, portugueseChapter, lawChapter] = await Promise.all([
    goalFixture({ examBlueprintId: blueprint.id, kind: "exam", title: "Câmara", userId: user.id }),
    libraryChapterFixture({ title: "Grafia e coesão" }),
    libraryChapterFixture({ title: "A Constituição de 1988" }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: cohesion.id }),
  ]);

  const graphSkill = (
    skill: { id: string; name: string },
    area: string,
    courseId: string,
    topic: string,
  ) => ({
    area,
    courseIds: [courseId],
    lessons: 2,
    name: skill.name,
    round: 0,
    skillId: skill.id,
    ...(topics ? { topics: [topic] } : {}),
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        graphSkill(orthography, "Língua Portuguesa", portugueseCourse.id, "Ortografia"),
        graphSkill(cohesion, "Língua Portuguesa", portugueseCourse.id, "Coesão textual"),
        graphSkill(principles, "Direito Constitucional", lawCourse.id, "Princípios fundamentais"),
      ],
    },
    inputsKey: "stages:2:fixture",
  });

  await Promise.all([
    planItemFixture({
      chapterId: portugueseChapter.id,
      planId: plan.id,
      position: 0,
      skillId: orthography.id,
      status: "done",
    }),
    planItemFixture({
      chapterId: lawChapter.id,
      planId: plan.id,
      position: 1,
      skillId: principles.id,
    }),
    planItemFixture({
      chapterId: portugueseChapter.id,
      lessonId: lesson.id,
      planId: plan.id,
      position: 2,
    }),
    planItemFixture({ chapterId: lawChapter.id, kind: "chapter", planId: plan.id, position: 3 }),
    chapterSkillFixture({ chapterId: lawChapter.id, skillId: principles.id }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  mockSession(user.id);

  return {
    goal,
    lawChapter,
    portugueseChapter,
    skills: { cohesion, orthography, principles },
    user,
  };
}

function oneLessonSkill(skill: { id: string; name: string }, area: string) {
  return { area, lessons: 1, name: skill.name, round: 0, skillId: skill.id };
}

async function readTopicStatus(name: string) {
  const result = await getPathSyllabusView();
  const syllabus = result.status === "ready" ? result.syllabus : null;

  return syllabus?.subjects
    .flatMap((subject) => subject.topics)
    .find((topic) => topic.name === name)?.status;
}

/** The syllabus of a learner whose plan teaches the exam's written test. */
async function readWritingSyllabus(structure: ExamStructure) {
  const [user, blueprint, writing] = await Promise.all([
    userFixture(),
    examBlueprintFixture({ structure }),
    skillFixture({ name: "Write a short answer" }),
  ]);

  const goal = await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id });

  await planFixture({
    goalId: goal.id,
    graph: { skills: plannedSkills([{ ...writing, area: "Writing" }]) },
    inputsKey: "stages:2:fixture",
  });

  mockSession(user.id);

  const result = await getPathSyllabusView({ goalId: goal.id });
  return result.status === "ready" ? result.syllabus : null;
}

describe(getPathSyllabusView, () => {
  it("keeps a pending language out of ungrouped study even when both options still have lessons", async () => {
    const group = "Segunda Fase";
    const choiceGroup = "Idioma adicional";
    const areas = ["Geografia", "Língua Espanhola", "Língua Francesa"];
    const user = await userFixture();

    const blueprint = await examBlueprintFixture({
      language: "pt",
      name: "CACD",
      structure: blueprintStructure({
        subjects: areas.map((name, index) => ({
          ...(index > 0 && { choiceGroup }),
          citation,
          group,
          name,
          questions: null,
          topics: [],
          weight: null,
        })),
      }),
    });

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "pt",
      userId: user.id,
    });

    const skills = await Promise.all(
      areas.map(async (area) => oneLessonSkill(await skillFixture({ name: area }), area)),
    );

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills },
      inputsKey: "stages:2:fixture",
    });

    mockSession(user.id);

    async function subjects() {
      const result = await getPathSyllabusView({ goalId: goal.id });

      return result.status === "ready"
        ? result.syllabus.subjects.map((subject) => [subject.group, subject.name])
        : null;
    }

    await expect(subjects()).resolves.toStrictEqual([[group, "Geografia"]]);

    await db
      .update(tables.plans)
      .set({ settings: { examChoices: [{ group: choiceGroup, subjects: ["Língua Espanhola"] }] } })
      .where(eq(tables.plans.id, plan.id));

    await expect(subjects()).resolves.toStrictEqual([
      [group, "Geografia"],
      [group, "Língua Espanhola"],
    ]);
  });

  it("links a syllabus subject to the written section named by its notice group", async () => {
    const syllabus = await readWritingSyllabus(CGU);

    expect(syllabus?.writtenPractice?.subjects).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ points: expect.objectContaining({ name: "Written test" }) }),
      ]),
    );

    expect(syllabus?.subjects.find(({ name }) => name === "Writing")).toMatchObject({
      areas: ["Writing"],
      group: "Written test",
      writtenPart: "Written test",
    });
  });

  it("links the written test's subject to an essay the notice gives no paper of its own", async () => {
    const syllabus = await readWritingSyllabus({
      ...CGU,
      formats: [
        {
          citation: { passage: "Notice", sourceId: "" },
          description: "One essay, 20 to 30 lines.",
          kind: "essay",
          options: null,
          sections: ["Written test"],
        },
      ],
      mock: CGU.mock && {
        ...CGU.mock,
        sections: CGU.mock.sections.filter(({ kind }) => kind !== "written"),
      },
    });

    const [part] = syllabus?.writtenPractice?.subjects ?? [];

    expect(part?.points.name).toBe("One essay, 20 to 30 lines.");

    expect(
      syllabus?.subjects.map(({ name, writtenPart }) => ({ name, writtenPart })),
    ).toStrictEqual([
      { name: "Control", writtenPart: undefined },
      { name: "Writing", writtenPart: part?.points.name },
    ]);
  });

  it("captions the course weights in the learner's language, never the source's", async () => {
    const [user, blueprint, algebra] = await Promise.all([
      userFixture(),
      examBlueprintFixture(EGE_ROW),
      skillFixture({ name: "Solve equations" }),
    ]);

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: blueprint.id,
        language: "en",
        wordedAt: new Date(),
        words: {
          ...EGE_WORDS,
          "Основной период 2026": "Main period 2026",
          "Разбор экзамена": "Exam review",
        },
      });

    const goal = await goalFixture({
      details: {
        courseWeights: {
          course: "Medicine",
          edition: "Основной период 2026",
          institution: "Moscow State University",
          source: { title: "Разбор экзамена", url: "https://example.com/weights" },
          status: "found",
          subjects: [{ name: "Algebra", weight: 2 }],
        },
        institution: "Moscow State University",
        targetCourse: "Medicine",
      },
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "en",
      userId: user.id,
    });

    await planFixture({
      goalId: goal.id,
      graph: { skills: [oneLessonSkill(algebra, "Algebra")] },
      inputsKey: "stages:2:fixture",
    });

    mockSession(user.id);

    const result = await getPathSyllabusView({ goalId: goal.id });
    const syllabus = result.status === "ready" ? result.syllabus : null;

    expect(syllabus?.courseWeights).toMatchObject({
      edition: "Main period 2026",
      source: { title: "Exam review", url: "https://example.com/weights" },
    });
  });

  it("requires a session and the learner's own goal with a plan", async () => {
    const { goal } = await signedInExamLearner({ topics: false });

    mockSession(null);

    await expect(getPathSyllabusView()).resolves.toStrictEqual({ status: "unauthorized" });

    const other = await signInLearner();

    await expect(getPathSyllabusView({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getPathSyllabusView()).resolves.toStrictEqual({ status: "noGoal" });

    const withoutPlan = await goalFixture({ userId: other.id });

    await expect(getPathSyllabusView({ goalId: withoutPlan.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("lists the notice's subjects and topics in its words, matched to the plan's areas", async () => {
    const { goal, lawChapter, portugueseChapter } = await signedInExamLearner({ topics: false });
    const result = await getPathSyllabusView();
    const syllabus = result.status === "ready" ? result.syllabus : null;

    expect(syllabus).toMatchObject({
      goal: { id: goal.id, kind: "exam", title: "Câmara" },
      kind: "notice",
      noticeUrl: "https://example.com/edital.pdf",
      topicCount: 3,
      topicsMapped: false,
    });

    expect(
      syllabus?.subjects.map((subject) => [
        subject.name,
        subject.group,
        subject.shortName,
        subject.imageUrl,
        subject.share,
        subject.lessonsDone,
        subject.lessonsTotal,
      ]),
    ).toStrictEqual([
      [
        "Língua Portuguesa",
        "Conhecimentos básicos (P1)",
        "Língua Portuguesa",
        "https://example.com/pt.webp",
        0.75,
        1,
        2,
      ],
      [
        "Noções de Direito Constitucional e de Regimento Interno da Câmara dos Deputados",
        "Conhecimentos específicos (P2)",
        "Direito Constitucional",
        "https://example.com/dc.webp",
        0.25,
        0,
        2,
      ],
    ]);

    expect(syllabus?.subjects[0]?.topics.map((topic) => [topic.name, topic.status])).toStrictEqual([
      ["Ortografia", null],
      ["Coesão textual", null],
    ]);

    expect(syllabus?.subjects[0]?.chapters).toStrictEqual([
      {
        chapterId: portugueseChapter.id,
        far: false,
        known: false,
        lessonsDone: 1,
        lessonsTotal: 2,
        plannedLessons: null,
        position: 1,
        skillId: null,
        state: "upcoming",
        title: "Grafia e coesão",
        writing: false,
      },
    ]);

    expect(syllabus?.subjects[1]?.chapters).toMatchObject([
      { chapterId: lawChapter.id, state: "current" },
    ]);
  });

  it("reports the pass mark separately from final score shares even with question counts", async () => {
    await signedInExamLearner({ mock: QUALIFYING_P2, topics: false });
    const result = await getPathSyllabusView();
    const subjects = result.status === "ready" ? result.syllabus.subjects : [];
    const [portuguese, law] = subjects;

    expect(law?.share).toBe(0);

    expect(law?.qualifyingParts).toStrictEqual([
      {
        max: null,
        minimum: { unit: "percent", value: 30 },
        name: "Conhecimentos específicos (P2)",
      },
    ]);

    expect(portuguese?.share).toBe(1);

    expect(subjects.map((subject) => subject.displayWeight?.percent)).toStrictEqual([100, 0]);
  });

  it("shows a class test's material by its headings, as the learner's material, not a notice", async () => {
    const user = await userFixture();
    const headings = ["Enzymes", "Glycolysis", "Krebs cycle"];

    const [material, ...skills] = await Promise.all([
      examBlueprintFixture({
        ownerId: user.id,
        structure: blueprintStructure({
          subjects: headings.map((name) => ({
            citation,
            name,
            questions: null,
            topics: [],
            weight: null,
          })),
        }),
        visibility: "private",
      }),
      ...headings.map((name) => skillFixture({ name: `Explain ${name}` })),
    ]);

    const goal = await goalFixture({
      examBlueprintId: material.id,
      kind: "exam",
      title: "Biochemistry test",
      userId: user.id,
    });

    await planFixture({
      goalId: goal.id,
      graph: {
        skills: plannedSkills(
          skills.map((skill, index) => ({ ...skill, area: headings[index], lessons: 2 })),
        ),
      },
      inputsKey: "stages:2:fixture",
    });

    mockSession(user.id);

    const result = await getPathSyllabusView({ goalId: goal.id });
    const syllabus = result.status === "ready" ? result.syllabus : null;

    expect(syllabus).toMatchObject({ fromMaterial: true, kind: "notice", topicCount: 0 });
    expect(syllabus?.subjects.map((subject) => subject.name)).toStrictEqual(headings);
  });

  it("ticks each topic once the plan's skills say which topics they teach", async () => {
    await signedInExamLearner({ topics: true });
    const result = await getPathSyllabusView();
    const syllabus = result.status === "ready" ? result.syllabus : null;

    expect(syllabus?.topicsMapped).toBe(true);
    expect(syllabus?.subjects.map((subject) => subject.topicsStudied)).toStrictEqual([1, 0]);

    expect(
      syllabus?.subjects.flatMap((subject) =>
        subject.topics.map((topic) => [topic.name, topic.status]),
      ),
    ).toStrictEqual([
      ["Ortografia", "studied"],
      ["Coesão textual", "toStudy"],
      ["Princípios fundamentais", "toStudy"],
    ]);
  });

  it("credits every skill a test covered but counts the lesson only in its original subject", async () => {
    const user = await userFixture();

    const [membrane, osmosis, chapter, lesson] = await Promise.all([
      skillFixture({ name: "Explicar a membrana" }),
      skillFixture({ name: "Responder sobre osmose" }),
      libraryChapterFixture({ title: "Membrana e osmose" }),
      libraryLessonFixture({ title: "Osmose em questões dissertativas" }),
    ]);

    const goal = await goalFixture({ kind: "learn", title: "Célula", userId: user.id });

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: plannedSkills([membrane, osmosis].map((skill) => ({ ...skill, area: skill.name }))),
      },
      inputsKey: "stages:2:fixture",
    });

    await Promise.all([
      chapterSkillFixture({ chapterId: chapter.id, skillId: membrane.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: osmosis.id }),
      planItemFixture({
        chapterId: chapter.id,
        lessonId: lesson.id,
        planId: plan.id,
        position: 0,
        skillId: osmosis.id,
        status: "testedOut",
      }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    mockSession(user.id);

    const result = await getPathSyllabusView({ goalId: goal.id });
    const subjects = result.status === "ready" ? result.syllabus.subjects : [];

    expect(
      subjects.map((subject) => [
        subject.name,
        subject.notPlannedReason,
        subject.lessonsDone,
        subject.lessonsKnown,
      ]),
    ).toStrictEqual([
      ["Explicar a membrana", null, 0, 0],
      ["Responder sobre osmose", null, 0, 1],
    ]);
  });

  it("tags topics past exams asked a lot, with their source, under the notice's headings", async () => {
    const { goal } = await signedInExamLearner({ topics: false });
    const source = { title: "Os assuntos que mais caem", url: "https://example.com/ranking" };

    await db
      .update(tables.examBlueprints)
      .set({
        structure: {
          ...noticeStructure(),
          pastTopicFrequency: {
            checkedAt: "2026-10-07T10:00:00.000Z",
            subjects: [
              {
                basis: "questões de 2015 a 2025",
                name: "Língua Portuguesa",
                source,
                topics: [{ appearances: null, level: "high", topic: "Coesão textual" }],
              },
            ],
          },
          subjects: noticeStructure().subjects.map((subject, index) =>
            index === 0
              ? {
                  ...subject,
                  topicGroups: [
                    { name: "Gramática", topics: ["Ortografia"] },
                    { name: "Texto", topics: ["Coesão textual"] },
                  ],
                }
              : subject,
          ),
        },
        topicFrequency: [
          {
            appearances: 4,
            basis: "4 de 10 questões da prova de 2025",
            citation,
            level: "medium",
            subject: "Língua Portuguesa",
            topic: "Ortografia",
          },
        ],
      })
      .where(eq(tables.examBlueprints.id, goal.examBlueprintId ?? ""));

    const result = await getPathSyllabusView();
    const subjects = result.status === "ready" ? result.syllabus.subjects : [];

    expect(
      subjects.map((subject) =>
        subject.topics.map(({ frequency, heading, name }) => [name, frequency, heading]),
      ),
    ).toStrictEqual([
      [
        ["Ortografia", "medium", "Gramática"],
        ["Coesão textual", "high", "Texto"],
      ],
      [["Princípios fundamentais", null, null]],
    ]);

    expect(subjects[0]?.topicFrequencySource).toStrictEqual({
      basis: "questões de 2015 a 2025",
      ...source,
    });
  });

  it("says a topic is known only after its own quick answer and three low-guess taps", async () => {
    const { goal, lawChapter, user } = await signedInExamLearner({ topics: true });
    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    const skillId =
      parsePlanGraph(plan.graph).skills.find((entry) => entry.name === "Aplicar os princípios")
        ?.skillId ?? "";

    await db
      .delete(tables.planItems)
      .where(matching.planItems({ chapterId: lawChapter.id, planId: plan.id }));

    const trueFalse = await Promise.all(
      Array.from({ length: 3 }, () => itemFixture({ format: "trueFalse", skillId })),
    );

    await Promise.all(
      trueFalse.map((item) =>
        attemptFixture({ isPlacement: true, itemId: item.id, skillId, userId: user.id }),
      ),
    );

    await expect(readTopicStatus("Princípios fundamentais")).resolves.toBe("notPlanned");

    const [bank] = await placementItemBank([skillId]);

    const answerRight = ({ answer, item }: NonNullable<typeof bank>[number]) =>
      attemptFixture({ answer, isPlacement: true, itemId: item.id, skillId, userId: user.id });

    await Promise.all(bank!.slice(0, 3).map((entry) => answerRight(entry)));

    await expect(readTopicStatus("Princípios fundamentais")).resolves.toBe("notPlanned");

    await answerRight(bank![3]!);

    await expect(readTopicStatus("Princípios fundamentais")).resolves.toBe("known");
  });

  it("gives each exam subject its preparation on the goal's scale, which adds up to the goal's", async () => {
    const { goal, skills, user } = await signedInExamLearner({ topics: false });
    const { orthography } = skills;

    const items = await Promise.all(
      Array.from({ length: 6 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: orthography.id }),
      ),
    );

    await Promise.all([
      attemptFixture({ skillId: orthography.id, userId: user.id }),
      ...items.map((item, index) =>
        attemptFixture({
          isCorrect: index > 0,
          itemId: item.id,
          skillId: orthography.id,
          userId: user.id,
        }),
      ),
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: new Date(),
        recallDays: 1,
        reps: 2,
        skillId: orthography.id,
        stability: 10,
        state: "learning",
        userId: user.id,
      }),
    ]);

    const [result, goalPreparation] = await Promise.all([
      getPathSyllabusView(),
      getPathGoalPreparation(goal.id),
    ]);

    const subjects = result.status === "ready" ? result.syllabus.subjects : [];
    const preparation = goalPreparation.status === "ready" ? goalPreparation.preparation : null;
    const [portuguese, law] = subjects;

    expect(portuguese?.preparation).toBeGreaterThan(0);
    expect(law?.preparation).toBe(0);
    expect(portuguese?.preparation).toBeGreaterThan(preparation?.value ?? 1);

    expect(
      preparation?.sections.reduce((sum, section) => sum + section.preparation * section.weight, 0),
    ).toBeCloseTo(preparation?.value ?? -1, 6);

    expect(preparation?.sections.map((section) => section.section).toSorted()).toStrictEqual([
      "Direito Constitucional",
      "Língua Portuguesa",
    ]);
  });

  it("keeps the goal's preparation within its subjects' when each has only a few answers", async () => {
    // Both independent reads compare the same instant; recall decays between real clock samples.
    vi.useFakeTimers({ toFake: ["Date"] });

    const { goal, skills, user } = await signedInExamLearner({ topics: false });
    const studied = [skills.orthography, skills.cohesion, skills.principles];
    const answered = [skills.orthography, skills.principles];

    const items = await Promise.all(
      answered.flatMap((skill) =>
        Array.from({ length: 3 }, () =>
          itemFixture({ content: choiceItemContent(), skillId: skill.id }),
        ),
      ),
    );

    await Promise.all([
      ...studied.flatMap((skill) => [
        attemptFixture({ skillId: skill.id, userId: user.id }),
        learnerSkillFixture({
          difficulty: 5,
          lastReviewedAt: new Date(),
          recallDays: 1,
          reps: 2,
          skillId: skill.id,
          stability: 10,
          state: "learning",
          userId: user.id,
        }),
      ]),
      ...items.map((item) =>
        attemptFixture({ itemId: item.id, skillId: item.skillId, userId: user.id }),
      ),
    ]);

    const [result, goalPreparation] = await Promise.all([
      getPathSyllabusView(),
      getPathGoalPreparation(goal.id),
    ]);

    const subjects = result.status === "ready" ? result.syllabus.subjects : [];
    const preparation = goalPreparation.status === "ready" ? goalPreparation.preparation : null;
    const shares = subjects.map((subject) => subject.preparation ?? -1);

    expect(shares).toHaveLength(2);
    expect(Math.min(...shares)).toBeGreaterThan(0);
    expect(preparation?.value).toBeGreaterThanOrEqual(Math.min(...shares) - 1e-9);
    expect(preparation?.value).toBeLessThanOrEqual(Math.max(...shares) + 1e-9);

    expect(subjects.map((subject) => subject.mastery)).toStrictEqual([null, null]);
    expect(preparation?.components.mastery.value).toBeNull();

    const more = await Promise.all(
      Array.from({ length: 2 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: skills.orthography.id }),
      ),
    );

    await Promise.all(
      more.map((item) =>
        attemptFixture({ itemId: item.id, skillId: item.skillId, userId: user.id }),
      ),
    );

    const [after, goalAfter] = await Promise.all([
      getPathSyllabusView(),
      getPathGoalPreparation(goal.id),
    ]);

    const subjectsAfter = after.status === "ready" ? after.syllabus.subjects : [];
    const valueAfter = goalAfter.status === "ready" ? goalAfter.preparation : null;
    const sharesAfter = subjectsAfter.map((subject) => subject.preparation ?? -1);

    expect(subjectsAfter.map((subject) => subject.mastery)).toStrictEqual([
      { answered: 5, correct: 5 },
      null,
    ]);

    expect(valueAfter?.components.mastery).toMatchObject({ answered: 5, correct: 5 });
    expect(sharesAfter[0]).toBeGreaterThan(shares[0] ?? 1);
    expect(valueAfter?.value).toBeGreaterThanOrEqual(Math.min(...sharesAfter) - 1e-9);
    expect(valueAfter?.value).toBeLessThanOrEqual(Math.max(...sharesAfter) + 1e-9);
  });

  it("shows a subject missing from the saved path and removes it from preparation when skipped", async () => {
    const { goal, lawChapter, skills, user } = await signedInExamLearner({ topics: false });
    const { orthography } = skills;

    const items = await Promise.all(
      Array.from({ length: 6 }, () =>
        itemFixture({ content: choiceItemContent(), skillId: orthography.id }),
      ),
    );

    await Promise.all([
      attemptFixture({ skillId: orthography.id, userId: user.id }),
      ...items.map((item) =>
        attemptFixture({ itemId: item.id, skillId: orthography.id, userId: user.id }),
      ),
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: new Date(),
        recallDays: 1,
        reps: 2,
        skillId: orthography.id,
        stability: 10,
        state: "learning",
        userId: user.id,
      }),
      db
        .delete(tables.planItems)
        .where(matching.planItems({ chapterId: lawChapter.id, plan: { goalId: goal.id } })),
    ]);

    const read = async () => {
      const [result, goalPreparation] = await Promise.all([
        getPathSyllabusView(),
        getPathGoalPreparation(goal.id),
      ]);

      return {
        subjects: result.status === "ready" ? result.syllabus.subjects : [],
        value: goalPreparation.status === "ready" ? goalPreparation.preparation.value : null,
      };
    };

    const { subjects, value } = await read();
    const [portuguese, law] = subjects;

    expect(law?.notPlannedReason).toBe("missing");
    expect(law?.preparation).toBeNull();
    expect(law?.mastery).toBeNull();
    expect(portuguese?.preparation).toBeGreaterThan(value ?? 1);
    expect(value).toBeGreaterThanOrEqual(0);

    await db
      .update(tables.plans)
      .set({ settings: { skippedAreas: ["Direito Constitucional"] } })
      .where(eq(tables.plans.goalId, goal.id));

    const skipped = await read();

    expect(skipped.subjects[1]?.notPlannedReason).toBe("skipped");
    expect(skipped.subjects[1]?.preparation).toBeNull();
    expect(skipped.value).toBeCloseTo(skipped.subjects[0]?.preparation ?? -1, 6);
  });

  it("measures a goal that isn't an exam in lessons: its modules' bars added up, finished at 100%", async () => {
    const user = await userFixture();

    const [first, second, third] = await Promise.all([
      skillFixture({ name: "Ler um gráfico de preços" }),
      skillFixture({ name: "Entender dividendos" }),
      skillFixture({ name: "Montar uma carteira" }),
    ]);

    const goal = await goalFixture({ kind: "learn", title: "Bolsa de valores", userId: user.id });

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          oneLessonSkill(first, "Como a bolsa funciona"),
          oneLessonSkill(second, "Como a bolsa funciona"),
          oneLessonSkill(third, "Investir"),
        ],
      },
      inputsKey: "stages:2:fixture",
    });

    const [ahead] = await Promise.all([
      planItemFixture({ planId: plan.id, position: 2, skillId: third.id }),
      planItemFixture({ planId: plan.id, position: 0, skillId: first.id, status: "done" }),
      planItemFixture({ planId: plan.id, position: 1, skillId: second.id, status: "testedOut" }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    mockSession(user.id);

    const midway = await getPathSyllabusView();
    const syllabus = midway.status === "ready" ? midway.syllabus : null;

    expect(syllabus?.subjects.map((subject) => subject.preparation)).toStrictEqual([null, null]);
    expect(syllabus?.lessons).toStrictEqual({ done: 2, known: 1, total: 3 });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.id, ahead.id));

    const finished = await getPathSyllabusView();

    expect(finished.status === "ready" && finished.syllabus.lessons).toStrictEqual({
      done: 3,
      known: 1,
      total: 3,
    });
  });

  it.each(["outside", "across"])(
    "keeps each subject's studied and known lessons after staff merge %s the subject",
    async (target) => {
      const user = await userFixture();
      const { goal } = await unplannedGoalFixture({ userId: user.id });

      const { graph, skills, lessons } = await planLibraryFixture({
        chapterPerSkill: true,
        skills: [
          { area: "Alpha", lessons: 1 },
          { area: "Alpha", lessons: 1 },
          { area: "Beta", lessons: 1 },
          { area: "Beta", lessons: 1 },
        ],
      });

      await createGoalPath({ goalId: goal.id, graph });

      await db
        .update(tables.planItems)
        .set({ completedAt: new Date(), status: "done" })
        .where(eq(tables.planItems.lessonId, lessons[0]?.id ?? ""));

      await db
        .update(tables.planItems)
        .set({ completedAt: new Date(), status: "testedOut" })
        .where(
          matching.planItems({ lessonId: { in: lessons.slice(1, 3).map((lesson) => lesson.id) } }),
        );

      const check = async () => {
        mockSession(user.id);

        await expect(listCurrentUserGoalPaths()).resolves.toMatchObject({
          goals: [{ plan: { lessonsDone: 3, lessonsTotal: 4 } }],
        });

        await expect(getGoalPath(goal.id)).resolves.toMatchObject({
          plan: { numbers: { known: 2, studied: 1, total: 4 } },
        });

        await expect(getPathSyllabusView({ goalId: goal.id })).resolves.toMatchObject({
          syllabus: {
            lessons: { done: 3, known: 2, total: 4 },
            subjects: [
              { lessonsDone: 1, lessonsKnown: 1, lessonsTotal: 2, name: "Alpha" },
              { lessonsDone: 0, lessonsKnown: 1, lessonsTotal: 2, name: "Beta" },
            ],
          },
        });
      };

      if (target === "across") {
        await db
          .update(tables.planItems)
          .set({ facts: null })
          .where(eq(tables.planItems.lessonId, lessons[0]?.id ?? ""));
      }

      await check();
      const survivor = target === "outside" ? await skillFixture() : skills[2];
      await mergeSkills({ duplicateId: skills[0]?.id ?? "", survivorId: survivor?.id ?? "" });
      await check();
      await refreshGoalPath({ goalId: goal.id });
      await check();

      const changed = await changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: ["Alpha"], kind: "skipAreas" }] },
      });

      if (changed.status !== "applied") {
        throw new Error(changed.status);
      }

      await check();

      await expect(
        decidePathChange({
          changeId: changed.changeId,
          decision: { status: "undone" },
          goalId: goal.id,
        }),
      ).resolves.toMatchObject({ status: "updated" });

      await check();

      await db.delete(tables.lessons).where(eq(tables.lessons.id, lessons[0]?.id ?? ""));
      await check();
    },
  );
});
