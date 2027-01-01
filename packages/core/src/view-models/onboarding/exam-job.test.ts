import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { NEW_ATTEMPT_COST_MICROS, getDailySpendBudgetMicros } from "../../entitlements/limits";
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

async function guestJobExamGoal() {
  const goal = await jobExamGoal();
  await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, goal.userId));
  return goal;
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

  it("pays for each change after the first answer and one correction, even sent at once", async () => {
    const goal = await jobExamGoal();

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free") - NEW_ATTEMPT_COST_MICROS.research,
      count: 1,
      kind: "upload",
      userId: goal.userId,
    });

    await answerJob(goal, "Analista");
    await answerJob(goal, "Técnico");

    // A client can send the goal's details, so they can't say which answers were already covered.
    await db
      .update(tables.goals)
      .set({ details: { answered: [], examName: "Banco Central", examTarget: "position" } })
      .where(eq(tables.goals.id, goal.id));

    const changes = await Promise.all(["Auditor", "Procurador"].map((job) => answerJob(goal, job)));

    expect(changes.map(({ status }) => status).toSorted()).toStrictEqual(["limitReached", "saved"]);

    await expect(
      db.query.usageRecords.findMany({
        columns: { costMicros: true },
        orderBy: { costMicros: "asc" },
        where: { kind: "assist", userId: goal.userId },
      }),
    ).resolves.toStrictEqual([
      { costMicros: 0 },
      { costMicros: 0 },
      { costMicros: NEW_ATTEMPT_COST_MICROS.research },
    ]);
  });

  it("takes a guest's changes after the first answer from the day guests share, until theirs is used", async () => {
    const goal = await guestJobExamGoal();

    const statuses: string[] = [];

    for (const job of ["Analista", "Técnico", "Auditor", "Procurador", "Perito"]) {
      // oxlint-disable-next-line no-await-in-loop -- Which answer came first decides what it takes.
      const { status } = await answerJob(goal, job);
      statuses.push(status);
    }

    expect(statuses).toStrictEqual(["saved", "saved", "saved", "saved", "limitReached"]);

    const taken = await db.query.usageRecords.findMany({
      columns: { guestSpendMicros: true },
      orderBy: { guestSpendMicros: "asc" },
      where: { kind: "assist", userId: goal.userId },
    });

    expect(taken.map(({ guestSpendMicros }) => guestSpendMicros)).toStrictEqual([
      0,
      NEW_ATTEMPT_COST_MICROS.research,
      NEW_ATTEMPT_COST_MICROS.research,
      NEW_ATTEMPT_COST_MICROS.research,
    ]);
  });

  it("takes a guest's first change from the day guests share when research didn't wait for it", async () => {
    const goal = await guestJobExamGoal();

    await db
      .update(tables.goals)
      .set({
        details: { examName: "Banco Central", examTarget: "position", targetPosition: "Técnico" },
      })
      .where(eq(tables.goals.id, goal.id));

    await expect(answerJob(goal, "Analista")).resolves.toMatchObject({ status: "saved" });

    await expect(
      db.query.usageRecords.findMany({
        columns: { guestSpendMicros: true },
        where: { kind: "assist", userId: goal.userId },
      }),
    ).resolves.toStrictEqual([{ guestSpendMicros: NEW_ATTEMPT_COST_MICROS.research }]);
  });

  it("keeps the saved job and its exam when a change is refused", async () => {
    const exam = await examBlueprintFixture({ country: "BR", role: "Técnico" });
    const goal = await jobExamGoal(exam.id);

    await answerJob(goal, "Analista");
    await answerJob(goal, "Auditor");

    await db
      .update(tables.goals)
      .set({
        details: {
          answered: ["target"],
          examName: "Banco Central",
          examTarget: "position",
          targetPosition: "Técnico",
        },
        examBlueprintId: exam.id,
      })
      .where(eq(tables.goals.id, goal.id));

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: goal.userId,
    });

    await expect(answerJob(goal, "Procurador")).resolves.toMatchObject({ status: "limitReached" });
    await expect(readLinkedExam(goal)).resolves.toBe(exam.id);
    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ job: "Técnico" });

    // The same job again needs no research, so a used-up day doesn't refuse it.
    await expect(answerJob(goal, "Técnico")).resolves.toMatchObject({ status: "saved" });
  });
});
