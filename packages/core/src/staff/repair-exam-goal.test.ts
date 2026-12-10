import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import {
  ENGLISH,
  FOREIGN,
  SPANISH,
  choiceBlueprintFixture,
} from "../exams/choices/_test-utils/choice-blueprint";
import { loadExamPicks } from "../exams/choices/load-exam-choices";
import { unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { parsePlanSettings } from "../plans/path/plan-state";
import { saveAnswerInputs } from "../view-models/onboarding/_utils/save-onboarding-answer";
import { repairExamGoal } from "./repair-exam-goal";

async function signInCli({
  role = "admin",
  scopes = [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE],
}: { role?: "admin" | "user"; scopes?: string[] } = {}) {
  const user = await userFixture({ role });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function revealedExamGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();

  const goal = await goalFixture({
    details: { answered: ["level", "schedule"], examDay: "booked" },
    kind: "exam",
    planRevealedAt: new Date(),
    prompt: "study for my ground school exams, to be a licensed private pilot in canada",
    userId: user.id,
    ...attrs,
  });

  const plan = await planFixture({ goalId: goal.id });

  const finished = await planItemFixture({
    completedAt: new Date(),
    planId: plan.id,
    status: "done",
  });

  return { finished, goal };
}

function owedFollowUps(goalId: string) {
  return prisma.followUp.findMany({
    orderBy: { kind: "asc" },
    select: { kind: true },
    where: { key: goalId },
  });
}

async function choiceGoal(settings: object = {}) {
  const [user, blueprint] = await Promise.all([userFixture(), choiceBlueprintFixture()]);

  return unplannedGoalFixture({
    details: { answered: [] },
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: blueprint.language,
    settings,
    userId: user.id,
  });
}

/** Whether another connection waits on the plans table the test's transaction locked. */
async function readingPlans(): Promise<boolean> {
  const [waiting] = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%"plans"%'
  `;

  return (waiting?.count ?? 0n) > 0n;
}

const FAMILY = "ЕГЭ";
const PAPER = "ЕГЭ по физике";

async function familyGoal({
  examName = FAMILY,
  examSubjects = ["Физика"],
  noticeDate = null,
  targetDate = null,
}: {
  examName?: string;
  examSubjects?: string[];
  noticeDate?: string | null;
  targetDate?: Date | null;
} = {}) {
  const [user, blueprint, deck, lesson] = await Promise.all([
    userFixture(),
    examBlueprintFixture(),
    warmUpFixture(),
    libraryLessonFixture(),
  ]);

  const { goal, plan } = await unplannedGoalFixture({
    details: { answered: [], examName },
    examBlueprintId: blueprint.id,
    kind: "exam",
    language: blueprint.language,
    openingLessonId: lesson.id,
    openingSkill: { skill: { key: "russian" } },
    settings: { examSubjects, noticeDate, startDate: "2026-09-01" },
    targetDate,
    userId: user.id,
    warmUpId: deck.id,
  });

  const finished = await planItemFixture({
    completedAt: new Date(),
    planId: plan.id,
    status: "done",
  });

  return { blueprint, finished, goal, plan };
}

async function loadChoices(planId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });
  return parsePlanSettings(plan.settings).examChoices;
}

describe(repairExamGoal, () => {
  it("previews with a staff read login, applies only with the repair scope, and refuses a learner", async () => {
    const { goal } = await revealedExamGoal();

    const repair = (apply: boolean) =>
      repairExamGoal({ answer: { country: "CA" }, apply, goalId: goal.id });

    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(repair(false)).resolves.toMatchObject({ status: "preview" });
    await expect(repair(true)).resolves.toStrictEqual({ status: "missingScope" });

    await signInCli({ role: "user" });

    await expect(repair(false)).resolves.toStrictEqual({ status: "forbidden" });

    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(repair(true)).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      contentCountry: null,
    });
  });

  it("saves nothing over an answer that arrived after the repair read the goal", async () => {
    const { goal } = await revealedExamGoal({ contentCountry: "AU" });

    await expect(
      saveAnswerInputs({
        goal: { ...goal, contentCountry: null },
        input: { country: "CA", question: "contentCountry" },
        onlyIfMissing: true,
      }),
    ).resolves.toStrictEqual({ goalIds: [], status: "saved" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      contentCountry: "AU",
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([]);
  });

  it("previews a country without writing anything", async () => {
    await signInCli();

    const { goal } = await revealedExamGoal();

    await expect(
      repairExamGoal({ answer: { country: "CA" }, apply: false, goalId: goal.id }),
    ).resolves.toStrictEqual({
      after: { contentCountry: "CA", examChoices: [], examName: null, examSubjects: [] },
      before: { contentCountry: null, examChoices: [], examName: null, examSubjects: [] },
      status: "preview",
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      contentCountry: null,
      details: goal.details,
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([]);
  });

  it("saves the country as the learner's answer on a goal read before exams recorded it, keeping finished work", async () => {
    await signInCli();

    const { finished, goal } = await revealedExamGoal();

    await expect(
      repairExamGoal({ answer: { country: "CA" }, apply: true, goalId: goal.id }),
    ).resolves.toMatchObject({
      after: { contentCountry: "CA" },
      before: { contentCountry: null },
      status: "applied",
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      contentCountry: "CA",
      details: { answered: ["level", "schedule", "contentCountry"], countryDependent: true },
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([
      { kind: "rebuildGoalCurriculum" },
      { kind: "researchGoal" },
    ]);

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: finished.id } }),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("reports a repeated apply as unchanged and owes its work once", async () => {
    await signInCli();

    const { goal } = await revealedExamGoal();

    const apply = () => repairExamGoal({ answer: { country: "CA" }, apply: true, goalId: goal.id });

    const results = await Promise.all([apply(), apply(), apply()]);

    expect(results.filter(({ status }) => status === "applied")).toHaveLength(1);
    expect(results.filter(({ status }) => status === "unchanged")).toHaveLength(2);

    await expect(
      prisma.followUp.findMany({ select: { revision: true }, where: { key: goal.id } }),
    ).resolves.toStrictEqual([{ revision: 0 }, { revision: 0 }]);
  });

  it("leaves a country the learner already gave, and refuses one for an exam read as the same everywhere", async () => {
    await signInCli();

    const answered = await revealedExamGoal({ contentCountry: "AU" });

    const sameEverywhere = await revealedExamGoal({
      details: { answered: [], countryDependent: false },
    });

    await expect(
      repairExamGoal({ answer: { country: "CA" }, apply: true, goalId: answered.goal.id }),
    ).resolves.toStrictEqual({ status: "conflict" });

    await expect(
      repairExamGoal({ answer: { country: "AU" }, apply: true, goalId: answered.goal.id }),
    ).resolves.toMatchObject({ status: "unchanged" });

    await expect(
      repairExamGoal({ answer: { country: "CA" }, apply: true, goalId: sameEverywhere.goal.id }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      prisma.goal.findMany({
        orderBy: { contentCountry: "asc" },
        select: { contentCountry: true },
        where: { id: { in: [answered.goal.id, sameEverywhere.goal.id] } },
      }),
    ).resolves.toStrictEqual([{ contentCountry: "AU" }, { contentCountry: null }]);

    await expect(owedFollowUps(answered.goal.id)).resolves.toStrictEqual([]);
  });

  it("saves an option the exam offers and refuses one it doesn't", async () => {
    await signInCli();

    const { goal, plan } = await choiceGoal();

    await expect(
      repairExamGoal({
        answer: { choice: { group: FOREIGN, subjects: ["Klingon"] } },
        apply: true,
        goalId: goal.id,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      repairExamGoal({
        answer: { choice: { group: FOREIGN, subjects: [SPANISH] } },
        apply: true,
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({
      after: { examChoices: [{ group: FOREIGN, subjects: [SPANISH] }] },
      before: { examChoices: [] },
      status: "applied",
    });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [SPANISH] },
    ]);
  });

  it("never replaces an option the learner picked", async () => {
    await signInCli();

    const { goal, plan } = await choiceGoal({
      examChoices: [{ group: FOREIGN, subjects: [ENGLISH] }],
    });

    await expect(
      repairExamGoal({
        answer: { choice: { group: FOREIGN, subjects: [SPANISH] } },
        apply: true,
        goalId: goal.id,
      }),
    ).resolves.toStrictEqual({ status: "conflict" });

    await expect(loadChoices(plan.id)).resolves.toStrictEqual([
      { group: FOREIGN, subjects: [ENGLISH] },
    ]);
  });

  it("previews a paper without writing anything", async () => {
    await signInCli();

    const { blueprint, goal, plan } = await familyGoal();

    await expect(
      repairExamGoal({ answer: { paper: PAPER }, apply: false, goalId: goal.id }),
    ).resolves.toMatchObject({
      after: { examName: PAPER, examSubjects: [] },
      before: { examName: FAMILY, examSubjects: ["Физика"] },
      status: "preview",
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { examName: FAMILY },
      examBlueprintId: blueprint.id,
      warmUpId: goal.warmUpId,
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      settings: { examSubjects: ["Физика"] },
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([]);
  });

  it("makes the one subject the learner named the goal's exam, re-researched and rebuilt for that paper", async () => {
    await signInCli();

    const { finished, goal, plan } = await familyGoal();

    await expect(
      repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
    ).resolves.toMatchObject({
      after: { examName: PAPER, examSubjects: [] },
      before: { examName: FAMILY, examSubjects: ["Физика"] },
      status: "applied",
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { answered: [], examName: PAPER },
      displayName: goal.displayName,
      examBlueprintId: null,
      openingLessonId: null,
      openingSkill: null,
      title: goal.title,
      warmUpId: null,
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      settings: { startDate: "2026-09-01" },
    });

    await expect(loadExamPicks(goal.id)).resolves.toMatchObject({ examSubjects: [] });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([
      { kind: "rebuildGoalCurriculum" },
      { kind: "researchGoal" },
      { kind: "prepareGoalWarmUp" },
    ]);

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: finished.id } }),
    ).resolves.toMatchObject({ status: "done" });
  });

  it("drops the exam day the family's notice set and keeps one the learner gave", async () => {
    await signInCli();

    const day = new Date("2027-06-01T00:00:00.000Z");

    const [fromNotice, ownDay] = await Promise.all([
      familyGoal({ noticeDate: "2027-06-01", targetDate: day }),
      familyGoal({ targetDate: day }),
    ]);

    await Promise.all(
      [fromNotice, ownDay].map(({ goal }) =>
        repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
      ),
    );

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: fromNotice.goal.id } }),
    ).resolves.toMatchObject({ targetDate: null });

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: ownDay.goal.id } }),
    ).resolves.toMatchObject({ targetDate: day });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: fromNotice.plan.id } }),
    ).resolves.toMatchObject({ settings: { noticeDate: null } });
  });

  it("applies a paper once when applied again or at once", async () => {
    await signInCli();

    const { goal } = await familyGoal();

    const apply = () => repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id });

    const results = await Promise.all([apply(), apply(), apply()]);

    expect(results.filter(({ status }) => status === "applied")).toHaveLength(1);
    expect(results.filter(({ status }) => status === "unchanged")).toHaveLength(2);

    await expect(apply()).resolves.toMatchObject({ status: "unchanged" });

    await expect(
      prisma.followUp.findMany({ select: { revision: true }, where: { key: goal.id } }),
    ).resolves.toStrictEqual([{ revision: 0 }, { revision: 0 }, { revision: 0 }]);
  });

  it("reads a paper another repair saves mid-read as already applied", async () => {
    await signInCli();

    const { goal, plan } = await familyGoal();

    let repair: Promise<unknown> = Promise.resolve();

    // Another repair commits after this one reads the goal and before it reads the plan.
    await prisma.$transaction(async (tx) => {
      await tx.goal.update({
        data: { details: { answered: [], examName: PAPER } },
        where: { id: goal.id },
      });

      await tx.plan.update({
        data: { settings: { noticeDate: null, startDate: "2026-09-01" } },
        where: { id: plan.id },
      });

      await tx.$executeRaw`LOCK TABLE plans IN ACCESS EXCLUSIVE MODE`;

      repair = asAnotherRequest(() =>
        repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
      );

      await vi.waitFor(() => expect(asAnotherRequest(readingPlans)).resolves.toBe(true));
    });

    await expect(repair).resolves.toMatchObject({
      after: { examName: PAPER },
      status: "unchanged",
    });
  });

  it("refuses a paper unless the learner named exactly one subject", async () => {
    await signInCli();

    const [none, two] = await Promise.all([
      familyGoal({ examSubjects: [] }),
      familyGoal({ examSubjects: ["Физика", "Математика"] }),
    ]);

    await Promise.all(
      [none, two].map(({ goal }) =>
        expect(
          repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
        ).resolves.toStrictEqual({ status: "invalid" }),
      ),
    );

    await expect(
      prisma.goal.findMany({
        select: { details: true },
        where: { id: { in: [none.goal.id, two.goal.id] } },
      }),
    ).resolves.toStrictEqual([
      { details: { answered: [], examName: FAMILY } },
      { details: { answered: [], examName: FAMILY } },
    ]);

    await expect(owedFollowUps(two.goal.id)).resolves.toStrictEqual([]);
  });

  it("leaves a goal that already names the paper", async () => {
    await signInCli();

    const { blueprint, goal } = await familyGoal({ examName: PAPER, examSubjects: [] });

    await expect(
      repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
    ).resolves.toMatchObject({ after: { examName: PAPER }, status: "unchanged" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      examBlueprintId: blueprint.id,
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([]);
  });

  it("applies a paper only with the repair scope", async () => {
    await signInCli({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    const { goal } = await familyGoal();

    await expect(
      repairExamGoal({ answer: { paper: PAPER }, apply: true, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "missingScope" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { examName: FAMILY },
    });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([]);
  });

  it("finds no goal that isn't an active exam", async () => {
    await signInCli();

    const user = await userFixture();
    const goal = await goalFixture({ kind: "learn", userId: user.id });

    await expect(
      repairExamGoal({ answer: { country: "CA" }, apply: true, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
