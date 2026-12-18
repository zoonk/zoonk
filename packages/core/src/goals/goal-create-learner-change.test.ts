import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { addSaying } from "../profile/sayings/add-saying";
import { createGoal } from "./_utils/create-goal-records";
import { createPathGoals } from "./create-goals";
import { type GoalDraft } from "./goal-contract";

function draft(attrs: Partial<GoalDraft> = {}): GoalDraft {
  return {
    kind: "learn",
    language: "en",
    prompt: "Understand the world",
    title: "Understand the world",
    ...attrs,
  };
}

async function setup() {
  freezeClock();
  const user = await userFixture();
  const goal = await goalFixture({ status: "paused", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);
  return { goal, plan, user };
}

async function versions({ plan }: Awaited<ReturnType<typeof setup>>) {
  const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
  return { inputVersion: saved.inputVersion };
}

async function createOne(goalDraft = draft()) {
  const result = await createPathGoals({
    goals: [goalDraft],

    timeZone: "UTC",
  });

  if (result.status !== "created" || !result.goals[0]) {
    throw new Error(result.status);
  }

  return result.goals[0];
}

describe("new goal plan marks", () => {
  it("owes a compile for a saying saved before the first goal", async () => {
    const { id: userId } = await userFixture();
    mockSession(userId);
    await addSaying({ text: "Explain first" });
    const goal = await createOne();

    await expect(
      prisma.followUp.findMany({ where: { kind: "compileGoalLens", userId } }),
    ).resolves.toMatchObject([{ key: goal.id }]);
  });

  it("selects a new goal without changing another plan’s inputs", async () => {
    const day = await setup();
    const before = await versions(day);
    const created = await createOne();

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({ status: "active", userId: day.user.id });

    await expect(
      prisma.userLearningProfile.findUniqueOrThrow({ where: { userId: day.user.id } }),
    ).resolves.toMatchObject({ activeGoalId: created.id });

    await expect(versions(day)).resolves.toStrictEqual(before);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: created.id } }),
    ).resolves.toMatchObject({ inputVersion: 0 });
  });

  it("opens the first study plan when a card also starts a quick explanation", async () => {
    await setup();

    await expect(
      createPathGoals({
        goals: [
          draft({ kind: "explain" }),
          draft({ title: "Chemistry" }),
          draft({ title: "Physics" }),
        ],
      }),
    ).resolves.toMatchObject({
      goals: [
        { isActive: false },
        { isActive: true, title: "Chemistry" },
        { isActive: false, title: "Physics" },
      ],
      status: "created",
    });
  });

  it("retains the active goal for an explanation without publishing a redundant switch", async () => {
    const day = await setup();
    const before = await versions(day);
    const created = await createOne(draft({ kind: "explain" }));

    expect(created.isActive).toBe(false);

    await expect(
      prisma.userLearningProfile.findUniqueOrThrow({ where: { userId: day.user.id } }),
    ).resolves.toMatchObject({ activeGoalId: day.goal.id });

    await expect(versions(day)).resolves.toStrictEqual(before);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: created.id } }),
    ).resolves.toMatchObject({ inputVersion: 0 });
  });

  it("refuses a new goal's out-of-range date before writing anything", async () => {
    const day = await setup();
    const before = await versions(day);
    const goals = await prisma.goal.findMany({ where: { userId: day.user.id } });

    await expect(
      createPathGoals({
        goals: [draft({ kind: "exam", targetDate: "2000-01-01" })],
        timeZone: "UTC",
      }),
    ).rejects.toMatchObject({ name: "InputRangeError" });

    await expect(versions(day)).resolves.toStrictEqual(before);

    await expect(prisma.goal.findMany({ where: { userId: day.user.id } })).resolves.toStrictEqual(
      goals,
    );

    await expect(prisma.usageRecord.count({ where: { userId: day.user.id } })).resolves.toBe(0);

    await expect(prisma.plan.count({ where: { goal: { userId: day.user.id } } })).resolves.toBe(1);
  });

  it("a real creation constraint failure rolls back the pause, the plan mark and the claim", async () => {
    const day = await setup();

    const active = await prisma.goal.update({
      data: { status: "active" },
      where: { id: day.goal.id },
    });

    const before = await versions(day);

    await expect(
      createGoal({
        draft: draft(),
        id: day.goal.id,
        input: { goals: [draft()], pauseGoalId: day.goal.id, timeZone: "UTC" },
        select: true,
        testedLanguage: null,
        userId: day.user.id,
        viewer: { isGuest: false, tier: "free", userId: day.user.id },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    await expect(versions(day)).resolves.toStrictEqual(before);
    await expect(prisma.usageRecord.count({ where: { userId: day.user.id } })).resolves.toBe(0);

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: day.goal.id } }),
    ).resolves.toStrictEqual(active);
  });
});
