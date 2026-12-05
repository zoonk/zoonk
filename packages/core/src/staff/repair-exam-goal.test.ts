import {
  STAFF_PROPOSE_SCOPE,
  STAFF_READ_SCOPE,
  STAFF_REPAIR_SCOPE,
} from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import {
  ENGLISH,
  FOREIGN,
  FOREIGN_LANGUAGE,
  FRENCH,
  HISTORY,
  PHILOSOPHY,
  SPANISH,
  choiceBlueprintFixture,
  twoChoiceBlueprintFixture,
} from "../exams/choices/_test-utils/choice-blueprint";
import { unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { parsePlanSettings } from "../plans/planner/plan-state";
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
    settings,
    userId: user.id,
  });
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
      after: { contentCountry: "CA", examChoices: [] },
      before: { contentCountry: null, examChoices: [] },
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

  it("rebuilds for a first country that matches the goal language's own country", async () => {
    await signInCli();

    const { goal } = await revealedExamGoal({ language: "en" });

    await repairExamGoal({ answer: { country: "US" }, apply: true, goalId: goal.id });

    await expect(owedFollowUps(goal.id)).resolves.toStrictEqual([
      { kind: "rebuildGoalCurriculum" },
      { kind: "researchGoal" },
    ]);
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

  it("previews an option beside the learner's other picks", async () => {
    await signInCli();

    const [user, blueprint] = await Promise.all([userFixture(), twoChoiceBlueprintFixture()]);
    const history = { group: HISTORY, subjects: [PHILOSOPHY] };
    const language = { group: FOREIGN_LANGUAGE, subjects: [FRENCH] };

    const { goal } = await unplannedGoalFixture({
      details: { answered: [] },
      examBlueprintId: blueprint.id,
      kind: "exam",
      settings: { examChoices: [history] },
      userId: user.id,
    });

    await expect(
      repairExamGoal({ answer: { choice: language }, apply: false, goalId: goal.id }),
    ).resolves.toMatchObject({
      after: { examChoices: [history, language] },
      before: { examChoices: [history] },
      status: "preview",
    });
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
