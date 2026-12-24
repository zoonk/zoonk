import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  ENGLISH,
  FOREIGN,
  SOFTWARE,
  SPANISH,
  SPECIALTY,
  choiceBlueprintFixture,
  specialtyBlueprintFixture,
} from "../../exams/choices/_test-utils/choice-blueprint";
import { parsePlanSettings } from "../../plans/path/plan-state";
import {
  countActiveSourceGoals,
  linkGoalToExamBlueprint,
  toResearchPlanInput,
} from "./exam-learners";
import { MissingExamWordsError, listExamWords } from "./words/exam-words";
import { toExamText } from "./words/learner-exam";

const DETAILS = {
  examName: "OAB 1ª fase",
  examTarget: "pass",
  level: "basic",
  reason: "Quero sair do emprego na loja da Maria",
  role: "Estagiária",
};

const GOAL = {
  clarifications: [
    {
      answer: "No escritório do meu tio, em Pelotas",
      choices: [],
      question: "Onde você trabalha?",
    },
  ],
  contentCountry: null,
  details: DETAILS,
  kind: "exam" as const,
  prompt: "Sou a Sofia, estagiária em Pelotas, e quero passar na OAB em março",
  title: "Passar na OAB",
  uploadIds: [],
};

describe(toResearchPlanInput, () => {
  it("reads the exam the goal names, never the learner's own words", () => {
    const input = toResearchPlanInput(GOAL);

    expect(input).toStrictEqual({ details: "none", goal: "OAB 1ª fase", personal: false });

    expect(JSON.stringify(input)).not.toMatch(/Sofia|Pelotas|Maria|Estagiária|escritório/u);
  });

  it("keeps what the learner wrote for a goal from their own material", () => {
    const uploaded = toResearchPlanInput({ ...GOAL, uploadIds: ["upload"] });

    const classTest = toResearchPlanInput({
      ...GOAL,
      details: { ...DETAILS, materialIntent: "exam" },
    });

    expect(uploaded.goal).toBe(
      `Passar na OAB\n${GOAL.prompt}\n\nOnde você trabalha?\nNo escritório do meu tio, em Pelotas`,
    );

    expect(uploaded.details).toContain("Estagiária");
    expect(classTest.goal).toContain("Sofia");
    expect([uploaded.personal, classTest.personal]).toStrictEqual([true, true]);
  });
});

describe(linkGoalToExamBlueprint, () => {
  it("keeps an ENEM answer when research links a translated record with different labels", async () => {
    const user = await userFixture();

    const original = await examBlueprintFixture({
      language: "en",
      name: "ENEM",
      structure: {
        formats: [],
        mock: null,
        rules: [],
        subjects: ["English", "Spanish"].map((name) => ({
          choiceGroup: "Foreign language",
          citation: { passage: "English or Spanish", sourceId: "notice" },
          name,
          questions: 5,
          topics: [],
          weight: null,
        })),
      },
    });

    const blueprint = await choiceBlueprintFixture();

    const translations = new Map([
      [FOREIGN, "Foreign language paper"],
      [ENGLISH, "English language"],
      [SPANISH, "Spanish language"],
      ["Inglês", "English"],
      ["Espanhol", "Spanish"],
    ]);

    const words = Object.fromEntries(
      listExamWords(toExamText(blueprint)).map(({ text }) => [
        text,
        translations.get(text) ?? text,
      ]),
    );

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId: blueprint.id,
      language: "en",
      words,
    });

    const goal = await goalFixture({
      details: { answered: ["examChoice"] },
      examBlueprintId: original.id,
      kind: "exam",
      language: "en",
      userId: user.id,
    });

    await planFixture({
      goalId: goal.id,
      settings: { examChoices: [{ group: "Foreign language", subjects: ["English"] }] },
    });

    await linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id });
    const saved = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanSettings(saved.settings).examChoices).toStrictEqual([
      { group: "Foreign language paper", subjects: ["English language"] },
    ]);
  });

  it("gives an exam goal the language its exam's notice says it tests, and keeps it without one", async () => {
    const user = await userFixture();

    const testedLanguage = {
      citation: {
        passage: "PTE Academic is a computer-based academic English test.",
        sourceId: "s",
      },
      language: "en",
    };

    const [pte, other, goal, unread] = await Promise.all([
      examBlueprintFixture({
        name: "PTE Academic",
        structure: { formats: [], mock: null, rules: [], subjects: [], testedLanguage },
      }),
      examBlueprintFixture(),
      goalFixture({ kind: "exam", title: "PTE Academic 65", userId: user.id }),
      goalFixture({ kind: "exam", targetLanguage: "es", title: "DELE B2", userId: user.id }),
    ]);

    await Promise.all([
      linkGoalToExamBlueprint({ examBlueprintId: pte.id, goalId: goal.id }),
      linkGoalToExamBlueprint({ examBlueprintId: other.id, goalId: unread.id }),
    ]);

    const goals = await prisma.orm.public.Goal.where((row) =>
      row.id.in([goal.id, unread.id]),
    ).all();

    expect(
      Object.fromEntries(
        goals.map((row) => [row.title, [row.examBlueprintId, row.targetLanguage]]),
      ),
    ).toStrictEqual({ "DELE B2": [other.id, "es"], "PTE Academic 65": [pte.id, "en"] });
  });

  it.each([true, false])("keeps a placed exam in its country (%s)", async (countryDependent) => {
    const user = await userFixture();

    const [american, canadian, international, placed, unplaced] = await Promise.all([
      examBlueprintFixture({ country: "US", name: "Private Pilot Certificate" }),
      examBlueprintFixture({ country: "CA", name: "Private Pilot Licence" }),
      examBlueprintFixture({ country: "ZZ", name: "IELTS Academic" }),
      goalFixture({
        contentCountry: "CA",
        details: { countryDependent },
        kind: "exam",
        userId: user.id,
      }),
      goalFixture({ details: { countryDependent: true }, kind: "exam", userId: user.id }),
    ]);

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: american.id, goalId: placed.id }),
    ).resolves.toBe(false);

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: international.id, goalId: placed.id }),
    ).resolves.toBe(true);

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: canadian.id, goalId: placed.id }),
    ).resolves.toBe(true);

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: american.id, goalId: unplaced.id }),
    ).resolves.toBe(true);

    const goals = await prisma.orm.public.Goal.where((row) =>
      row.id.in([placed.id, unplaced.id]),
    ).all();

    expect(Object.fromEntries(goals.map((row) => [row.id, row.examBlueprintId]))).toStrictEqual({
      [placed.id]: canadian.id,
      [unplaced.id]: american.id,
    });
  });

  it("takes the specialty the learner's stated position names, and never one only their goal's words name", async () => {
    const user = await userFixture();

    const [blueprint, named, refused] = await Promise.all([
      specialtyBlueprintFixture(),
      goalFixture({
        details: {
          answered: [],
          positionFromReading: "Auditor Federal – Desenvolvimento de Sistemas",
          targetPosition: "Auditor Federal – Desenvolvimento de Sistemas",
        },
        kind: "exam",
        language: "pt",
        prompt: "Passar na CGU como auditor",
        userId: user.id,
      }),
      goalFixture({
        details: { answered: [] },
        kind: "exam",
        language: "pt",
        prompt: "Passar na CGU, mas não quero Desenvolvimento de Sistemas",
        userId: user.id,
      }),
    ]);

    await Promise.all([planFixture({ goalId: named.id }), planFixture({ goalId: refused.id })]);

    await Promise.all([
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: named.id }),
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: refused.id }),
    ]);

    const plans = await prisma.orm.public.Plan.where((row) =>
      row.goalId.in([named.id, refused.id]),
    ).all();

    const picks = (goalId: string) =>
      parsePlanSettings(plans.find((plan) => plan.goalId === goalId)?.settings).examChoices;

    expect(picks(named.id)).toStrictEqual([{ group: SPECIALTY, subjects: [SOFTWARE] }]);
    expect(picks(refused.id)).toStrictEqual([]);
  });

  it("saves a named option under the name the learner reads, and refuses an exam with no words in their language", async () => {
    const user = await userFixture();
    const blueprint = await specialtyBlueprintFixture();

    const goal = await goalFixture({
      details: { answered: [], targetPosition: "Systems Development" },
      kind: "exam",
      language: "en",
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    const link = () => linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id });

    await expect(link()).rejects.toThrow(MissingExamWordsError);

    const list = listExamWords(toExamText(blueprint));

    const words = Object.fromEntries(
      list.map(({ text }) => [text, text === SOFTWARE ? "Systems Development" : `EN ${text}`]),
    );

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId: blueprint.id,
      language: "en",
      words,
    });

    await expect(link()).resolves.toBe(true);

    const plan = await prisma.orm.public.Plan.where({ goalId: goal.id }).firstOrThrow();

    expect(parsePlanSettings(plan.settings).examChoices).toStrictEqual([
      { group: `EN ${SPECIALTY}`, subjects: ["Systems Development"] },
    ]);
  });

  it("never changes a pick the learner already made when research links the notice again", async () => {
    const user = await userFixture();
    const blueprint = await specialtyBlueprintFixture();
    const auditing = [{ group: SPECIALTY, subjects: ["Auditoria"] }];

    const goal = await goalFixture({
      details: { targetPosition: "Desenvolvimento de Sistemas" },
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "pt",
      userId: user.id,
    });

    const plan = await planFixture({ goalId: goal.id, settings: { examChoices: auditing } });

    await linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id });

    const saved = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();

    expect(parsePlanSettings(saved.settings).examChoices).toStrictEqual(auditing);
    expect(saved.inputVersion).toBe(plan.inputVersion);
  });
});

describe(countActiveSourceGoals, () => {
  it("counts the learners of courses whose lessons read a law", async () => {
    const [course, law, user] = await Promise.all([
      courseFixture(),
      sourceFixture(),
      userFixture(),
    ]);

    const chapter = await libraryChapterFixture({ homeCourseId: course.id });
    const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });

    await Promise.all([
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
      prisma.orm.public.LessonSource.create({
        articles: [],
        lessonId: lesson.id,
        sourceId: law.id,
      }),
    ]);

    await expect(countActiveSourceGoals(law.id)).resolves.toBe(0);

    await goalFixture({ primaryCourseId: course.id, userId: user.id });

    await expect(countActiveSourceGoals(law.id)).resolves.toBe(1);
  });
});
