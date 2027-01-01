import { db, eq, foundRow, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import {
  ENGLISH,
  FOREIGN,
  FOREIGN_LANGUAGE,
  FRENCH,
  HISTORY,
  LANGUAGES,
  MATH,
  PHILOSOPHY,
  SOFTWARE,
  SPANISH,
  SPECIALTY,
  choiceBlueprintFixture,
  specialtyBlueprintFixture,
  twoChoiceBlueprintFixture,
} from "../../exams/choices/_test-utils/choice-blueprint";
import { loadChoices } from "../../exams/choices/_test-utils/load-choices";
import { linkGoalToExamBlueprint } from "../../library/exams/exam-learners";
import { unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getPathOnboarding } from "./get-onboarding";

async function setup() {
  const user = await userFixture();
  const blueprint = await choiceBlueprintFixture();

  const { goal, plan } = await unplannedGoalFixture({
    details: { answered: [] },
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: blueprint.language,
    userId: user.id,
  });

  mockSession(user.id);
  return { goal, plan };
}

async function specialtyGoal(prompt: string, details: object = {}) {
  const user = await userFixture();
  const blueprint = await specialtyBlueprintFixture();

  const { goal, plan } = await unplannedGoalFixture({
    details: { answered: [], ...details },
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: "pt",
    prompt,
    userId: user.id,
  });

  mockSession(user.id);
  return { goal, plan };
}

async function loadOnboarding(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Onboarding isn't ready: ${result.status}`);
  }

  return result.onboarding;
}

async function publicStructure(goalId: string) {
  const goal = foundRow(
    await db.query.goals.findFirst({ where: { id: goalId }, with: { examBlueprint: true } }),
  );

  return goal.examBlueprint?.structure;
}

describe("onboarding an exam with a choice", () => {
  it("replaces a subject the notice no longer names before showing which subjects to prepare", async () => {
    const { goal, plan } = await setup();

    await db
      .update(tables.plans)
      .set({ settings: { examSubjects: ["Física"] } })
      .where(eq(tables.plans.id, plan.id));

    const before = await loadOnboarding(goal.id);

    expect(before.examChoices).toMatchObject([
      { group: "Física", required: true, unavailable: ["Física"] },
    ]);

    expect(before.examSubjects).toStrictEqual([]);

    await expect(
      answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { choices: [{ group: "Física", subjects: [MATH] }], question: "examChoice" },
      }),
    ).resolves.toMatchObject({ status: "saved" });

    const after = await loadOnboarding(goal.id);

    expect(after.examSubjects.map((subject) => subject.name)).toStrictEqual([MATH]);
    expect(after.steps).not.toContain("examChoice");
  });

  it("asks which option the learner takes, and counts neither before they pick", async () => {
    const { goal } = await setup();
    const onboarding = await loadOnboarding(goal.id);

    expect(onboarding.steps).toContain("examChoice");
    expect(onboarding.decidesWhatFollows).toContain("examChoice");

    expect(onboarding.examChoices).toStrictEqual([
      {
        group: FOREIGN,
        leftOut: {
          examPoints: null,
          examQuestions: null,
          name: FOREIGN,
          points: null,
          questions: null,
        },
        options: [
          { fixedPick: null, name: ENGLISH, shortName: "Inglês" },
          { fixedPick: null, name: SPANISH, shortName: "Espanhol" },
        ],
        required: false,
        subjects: [],
        take: 1,
      },
    ]);

    expect(onboarding.examSubjects.map((subject) => subject.name)).toStrictEqual([LANGUAGES, MATH]);
  });

  it("keeps the pick with the plan and lists only that option from then on", async () => {
    const { goal, plan } = await setup();

    await expect(
      answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { choices: [{ group: FOREIGN, subjects: [SPANISH] }], question: "examChoice" },
      }),
    ).resolves.toStrictEqual({ movedTo: null, onboardingMissions: null, status: "saved" });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion + 1 });

    const onboarding = await loadOnboarding(goal.id);

    expect(onboarding.steps).not.toContain("examChoice");
    // Back reopens it, and a new pick changes the subjects that follow, so it still waits for its save.
    expect(onboarding.decidesWhatFollows).toContain("examChoice");
    expect(onboarding.examChoices[0]?.subjects).toStrictEqual([SPANISH]);

    expect(onboarding.examSubjects.map((subject) => subject.name)).toStrictEqual([
      LANGUAGES,
      SPANISH,
      MATH,
    ]);
  });

  it("leaves the choice for the plan when the learner decides later, and doesn't ask again", async () => {
    const { goal, plan } = await setup();

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { choices: null, question: "examChoice" },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);

    await expect(loadOnboarding(goal.id)).resolves.not.toMatchObject({
      steps: expect.arrayContaining(["examChoice"]),
    });
  });

  it("asks again with the options of the notice the goal moved to while the screen was open", async () => {
    const { goal, plan } = await setup();
    const shown = await loadOnboarding(goal.id);

    expect(shown.examChoices).toMatchObject([{ group: FOREIGN }]);

    // The learner's own copy of the notice names the choice and its options its own way.
    const renamed = JSON.stringify(await publicStructure(goal.id))
      .replaceAll(FOREIGN, "Idioma")
      .replaceAll(ENGLISH, "Inglês")
      .replaceAll(SPANISH, "Espanhol");

    const uploaded = await examBlueprintFixture({
      language: "pt",
      name: "ENEM",
      ownerId: goal.userId,
      structure: JSON.parse(renamed),
    });

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: uploaded.id, goalId: goal.id }),
    ).resolves.toBe(true);

    const answered = await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { choices: [{ group: FOREIGN, subjects: [ENGLISH] }], question: "examChoice" },
    });

    expect(answered).toMatchObject({ status: "saved" });
    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);

    await expect(loadOnboarding(goal.id)).resolves.toMatchObject({
      examChoices: [{ group: "Idioma", options: [{ name: "Inglês" }, { name: "Espanhol" }] }],
      steps: expect.arrayContaining(["examChoice"]),
    });
  });

  it("takes the specialty the learner's stated position names without asking, and saves it with their next answer", async () => {
    const { goal, plan } = await specialtyGoal("passar no concurso da CGU para auditor de TI", {
      positionFromReading: "Auditor de TI, desenvolvimento de sistemas",
      targetPosition: "Auditor de TI, desenvolvimento de sistemas",
    });

    const onboarding = await loadOnboarding(goal.id);

    expect(onboarding.steps).not.toContain("examChoice");
    expect(onboarding.examChoices).toMatchObject([{ group: SPECIALTY, subjects: [SOFTWARE] }]);
    expect(onboarding.examSubjects.map((subject) => subject.name)).toContain(SOFTWARE);
    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { level: "basic", question: "level" },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: SPECIALTY, subjects: [SOFTWARE] },
    ]);
  });

  // The goal reading records no position for these, so only the goal's own words name an option.
  it("asks which specialty when the goal only mentions studying the notice's data", async () => {
    const { goal } = await specialtyGoal("Passar na CGU, preciso estudar os dados do edital");
    const onboarding = await loadOnboarding(goal.id);

    expect(onboarding.steps).toContain("examChoice");
    expect(onboarding.examChoices).toMatchObject([{ group: SPECIALTY, subjects: [] }]);
  });

  it("takes the specialty when the position the learner types is its name, and the new one when they correct it", async () => {
    const { goal, plan } = await specialtyGoal("passar no concurso da CGU", {
      examTarget: "position",
    });

    const answer = (target: string) =>
      answerPathOnboardingQuestion({ goalId: goal.id, input: { question: "target", target } });

    await answer("Auditoria");
    await answer("Desenvolvimento de Sistemas");

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: SPECIALTY, subjects: [SOFTWARE] },
    ]);

    await expect(loadOnboarding(goal.id)).resolves.not.toMatchObject({
      steps: expect.arrayContaining(["examChoice"]),
    });
  });

  it.each<(string | null)[][]>([
    [["Auditoria", "Auditor Federal de Finanças e Controle, Desenvolvimento de Sistemas"]],
    [["Auditoria", null]],
  ])("asks which specialty when the last job they gave names none (%j)", async (jobs) => {
    const { goal, plan } = await specialtyGoal("passar no concurso da CGU", {
      examTarget: "position",
    });

    for (const target of jobs) {
      // oxlint-disable-next-line no-await-in-loop -- Each answer corrects the one before it.
      await answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { question: "target", target },
      });
    }

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);

    await expect(loadOnboarding(goal.id)).resolves.toMatchObject({
      steps: expect.arrayContaining(["examChoice"]),
    });
  });

  it("looks for the notice again, with nothing picked, when what they said isn't a job of it", async () => {
    const { goal, plan } = await specialtyGoal("passar no concurso da CGU", {
      examTarget: "position",
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { question: "target", target: "Ainda não sei, mas não quero Auditoria" },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);

    await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
      examBlueprintId: null,
    });
  });

  it("never picks for a learner who chose to decide later", async () => {
    const { goal, plan } = await specialtyGoal("passar no concurso da CGU", {
      examTarget: "position",
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { choices: null, question: "examChoice" },
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { question: "target", target: "Desenvolvimento de Sistemas" },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([]);
  });

  it("asks every choice of any exam and keeps each pick on its own", async () => {
    const user = await userFixture();
    const blueprint = await twoChoiceBlueprintFixture();

    const { goal, plan } = await unplannedGoalFixture({
      details: { answered: [] },
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "es",
      userId: user.id,
    });

    mockSession(user.id);

    await expect(loadOnboarding(goal.id)).resolves.toMatchObject({
      examChoices: [
        { group: HISTORY, subjects: [] },
        { group: FOREIGN_LANGUAGE, subjects: [] },
      ],
    });

    const picks = [
      { group: HISTORY, subjects: [PHILOSOPHY] },
      { group: FOREIGN_LANGUAGE, subjects: [FRENCH] },
    ];

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { choices: picks, question: "examChoice" },
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual(picks);

    const onboarding = await loadOnboarding(goal.id);

    expect(onboarding.examSubjects.map((subject) => subject.name)).toStrictEqual([
      "Lengua Castellana y Literatura II",
      PHILOSOPHY,
      FRENCH,
    ]);
  });
});
