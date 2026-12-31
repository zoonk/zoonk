import { type Goal, db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { linkGoalToExamBlueprint } from "../../library/exams/exam-learners";
import { loadResearchGoal } from "../../library/sources/plan-research";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";

async function jobExamGoal(examBlueprintId: string | null = null) {
  const user = await userFixture();

  return goalFixture({
    details: { answered: [], examName: "Banco Central", examTarget: "position" },
    examBlueprintId,
    kind: "exam",
    planRevealedAt: null,
    userId: user.id,
  });
}

function answerJob(goal: Goal, target: string | null) {
  return saveAnswerInputs({ goal, input: { question: "target", target } });
}

async function listOwed(goal: Goal): Promise<string[]> {
  const owed = await db.query.followUps.findMany({
    columns: { kind: true },
    orderBy: { kind: "asc" },
    where: { key: goal.id, userId: goal.userId },
  });

  return owed.map(({ kind }) => kind);
}

async function readLinkedExam(goal: Goal): Promise<string | null> {
  const { examBlueprintId } = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
  return examBlueprintId;
}

describe("the job an exam is for", () => {
  it.each(["Técnico", null])(
    "holds research until the learner answers, and lets it go on after %s",
    async (job) => {
      const goal = await jobExamGoal();

      await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: true });

      await answerJob(goal, job);

      await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: false });
      await expect(listOwed(goal)).resolves.toStrictEqual(["researchGoal"]);
    },
  );

  it.each([
    { keeps: false, owed: ["rebuildGoalCurriculum", "researchGoal"], role: "Analista" },
    { keeps: false, owed: ["rebuildGoalCurriculum", "researchGoal"], role: null },
    { keeps: true, owed: [], role: "Técnico, área de suporte" },
  ])(
    "corrects a plan built from the exam for $role once the learner says Técnico",
    async ({ keeps, owed, role }) => {
      const [exam, skill] = await Promise.all([
        examBlueprintFixture({ country: "BR", role }),
        skillFixture(),
      ]);

      const goal = await jobExamGoal(exam.id);
      await planFixture({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

      await answerJob(goal, "Técnico");

      await expect(readLinkedExam(goal)).resolves.toBe(keeps ? exam.id : null);
      await expect(listOwed(goal)).resolves.toStrictEqual(owed);
    },
  );

  it("never links the exam an older run found for a job the learner has corrected", async () => {
    const [exam, goal] = await Promise.all([
      examBlueprintFixture({ country: "BR" }),
      jobExamGoal(),
    ]);

    const link = (job: string) =>
      linkGoalToExamBlueprint({ examBlueprintId: exam.id, goalId: goal.id, job });

    await answerJob(goal, "Analista");
    const { job } = foundRow(await loadResearchGoal(goal.id));
    await answerJob(goal, "Técnico");

    await expect(link(job ?? "")).resolves.toBe(false);
    await expect(link("Técnico")).resolves.toBe(true);
    await expect(readLinkedExam(goal)).resolves.toBe(exam.id);
  });
});
