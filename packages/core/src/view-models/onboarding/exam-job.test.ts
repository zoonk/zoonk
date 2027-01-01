import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  NEW_ATTEMPT_COST_MICROS,
  getDailySpendBudgetMicros,
  getEstimatedCostMicros,
} from "../../entitlements/limits";
import { linkGoalToExamBlueprint } from "../../library/exams/exam-learners";
import { loadResearchGoal } from "../../library/sources/plan-research";
import { listExamJobs } from "./_utils/exam-entry-question";
import { saveAnswerInputs } from "./_utils/save-onboarding-answer";

async function jobExamGoal(examBlueprintId: string | null = null, examId: string | null = null) {
  const user = await userFixture();

  return goalFixture({
    details: { answered: [], examName: "Banco Central", examTarget: "position" },
    examBlueprintId,
    examId,
    kind: "exam",
    language: "pt",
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

  it("lists the jobs already read, and puts the learner on the one they say at once", async () => {
    const auditor = await examBlueprintFixture({ country: "BR", language: "pt", role: "Auditor" });
    const { examId } = auditor;

    const clerk = await examBlueprintFixture({
      examId,
      language: "pt",
      role: "Técnico do Seguro Social",
    });

    const goal = await jobExamGoal(null, examId);

    await expect(listExamJobs(goal)).resolves.toStrictEqual([
      "Auditor",
      "Técnico do Seguro Social",
    ]);

    await answerJob(goal, "tecnico - seguro social");

    await expect(readLinkedExam(goal)).resolves.toBe(clerk.id);
    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: false });
    await expect(listOwed(goal)).resolves.toStrictEqual(["researchGoal"]);

    // Another job has no notice here yet, so research looks for one.
    const answered = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    await answerJob(answered, "Procurador");

    await expect(readLinkedExam(goal)).resolves.toBeNull();
    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ examId, job: "Procurador" });
  });

  it("still asks which one when an app that doesn't list them lets the learner skip", async () => {
    const { examId } = await examBlueprintFixture({ language: "pt", role: "Auditor" });
    await examBlueprintFixture({ examId, language: "pt", role: "Técnico" });
    const goal = await jobExamGoal(null, examId);

    await answerJob(goal, null);

    await expect(loadResearchGoal(goal.id)).resolves.toMatchObject({ awaitingIdentity: true });
    await expect(listOwed(goal)).resolves.toStrictEqual([]);
  });

  it.each([
    { keeps: false, owed: ["rebuildGoalCurriculum", "researchGoal"], role: "Analista" },
    { keeps: false, owed: ["rebuildGoalCurriculum", "researchGoal"], role: null },
    { keeps: true, owed: ["researchGoal"], role: "Técnico, área de suporte" },
  ])(
    "corrects a plan built from the exam for $role once the learner says Técnico",
    async ({ keeps, owed, role }) => {
      const [exam, skill] = await Promise.all([
        examBlueprintFixture({ country: "BR", language: "pt", role }),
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
      examBlueprintFixture({ country: "BR", language: "pt" }),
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

  it("counts a job whose notice is already read as a small call, and keeps the free correction", async () => {
    const { examId } = await examBlueprintFixture({ language: "pt", role: "Auditor" });
    const technician = await examBlueprintFixture({ examId, language: "pt", role: "Técnico" });
    const goal = await jobExamGoal(null, examId);

    await answerJob(goal, "Auditor");
    await answerJob(goal, "Técnico");

    await expect(readLinkedExam(goal)).resolves.toBe(technician.id);

    await answerJob(goal, "Procurador");

    const spent = await db.query.usageRecords.findMany({
      columns: { costMicros: true },
      orderBy: { costMicros: "asc" },
      where: { kind: "assist", userId: goal.userId },
    });

    expect(spent).toStrictEqual([
      { costMicros: 0 },
      { costMicros: 0 },
      { costMicros: getEstimatedCostMicros({ generated: false, kind: "assist" }) },
    ]);
  });

  it("undoes a job, notice and name picked from the exam's list when it's refused", async () => {
    const first = await examBlueprintFixture({ language: "pt", role: "Fase 1" });
    const { examId, name } = first;
    await examBlueprintFixture({ examId, language: "pt", role: "Fase 2" });
    const user = await userFixture();

    const goal = await goalFixture({
      details: { examName: name },
      examId,
      kind: "exam",
      language: "pt",
      planRevealedAt: null,
      title: name,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    const pick = (subject: string) =>
      saveAnswerInputs({
        goal,
        input: { choices: [{ group: name, subjects: [subject] }], question: "examChoice" },
      });

    await expect(pick("Fase 1")).resolves.toMatchObject({ status: "saved" });
    await expect(readLinkedExam(goal)).resolves.toBe(first.id);

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: user.id,
    });

    const before = await db.query.goals.findFirst({ where: { id: goal.id }, with: { plan: true } });

    await expect(
      saveAnswerInputs({
        goal: foundRow(before),
        input: { choices: [{ group: name, subjects: ["Fase 2"] }], question: "examChoice" },
      }),
    ).resolves.toMatchObject({ status: "limitReached" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id }, with: { plan: true } }),
    ).resolves.toStrictEqual(before);
  });

  it("counts a job whose notice is out of date as research, since it's looked for again", async () => {
    const { examId } = await examBlueprintFixture({ language: "pt", role: "Auditor" });
    const past = new Date("2020-01-01");
    await examBlueprintFixture({ examDate: past, examId, language: "pt", role: "Técnico" });
    const goal = await jobExamGoal(null, examId);

    await answerJob(goal, "Auditor");
    await answerJob(goal, "Procurador");
    await answerJob(goal, "Técnico");

    await expect(
      db.query.usageRecords.findFirst({
        columns: { costMicros: true },
        orderBy: { costMicros: "desc" },
        where: { kind: "assist", userId: goal.userId },
      }),
    ).resolves.toStrictEqual({ costMicros: NEW_ATTEMPT_COST_MICROS.research });
  });

  it("keeps the saved job and its exam when a change is refused", async () => {
    const exam = await examBlueprintFixture({ country: "BR", language: "pt", role: "Técnico" });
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
