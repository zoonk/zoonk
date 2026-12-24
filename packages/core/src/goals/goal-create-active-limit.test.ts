import { type Goal, countRows, found, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { getAllowance } from "../entitlements/get-allowance";
import { buildPath } from "../plans/path/build-path";
import { createPathOnboardingGoals } from "../view-models/onboarding/create-onboarding-goals";
import { type GoalDraft } from "./goal-contract";
import { listCurrentUserGoalPaths } from "./list-current-user-goals";
import { updatePathGoal } from "./update-path-goal";

vi.mock("../plans/path/build-path", { spy: true });

const FREE_LIMIT = { limit: 3, period: "total", resource: "activeGoals", tier: "free" };

function draft(attrs: Partial<GoalDraft> = {}): GoalDraft {
  return {
    kind: "learn",
    language: "en",
    prompt: "Understand physics",
    title: "Understand physics",
    ...attrs,
  };
}

async function setup({ following = 0, plus = false } = {}) {
  const user = await userFixture();
  const goal = await goalFixture({ status: "paused", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

  const followed = await Promise.all(
    Array.from({ length: following }, () => goalFixture({ userId: user.id })),
  );

  if (plus) {
    await prisma.orm.public.Subscription.create({
      plan: "plus",
      provider: "zoonk",
      referenceId: user.id,
      status: "active",
    });
  }

  mockSession(user.id);
  return { followed, goal, plan, user };
}

async function versions({ plan }: Awaited<ReturnType<typeof setup>>) {
  const saved = await prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow();
  return { inputVersion: saved.inputVersion };
}

function countGoalClaims(userId: string) {
  return countRows(prisma.orm.public.UsageRecord.where({ kind: "goal", userId }));
}

async function full() {
  const day = await setup({ following: 2 });
  await found(prisma.orm.public.Goal.where({ id: day.goal.id }).updateAll({ status: "active" }));
  return day;
}

async function statusOf(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();
  return goal.status;
}

async function otherLearnersGoal() {
  const other = await userFixture();
  return goalFixture({ userId: other.id });
}

const FREE_LIMIT_REFUSAL = {
  refused: [{ decision: { limit: FREE_LIMIT, status: "limitReached" }, index: 0 }],
  status: "refused",
};

describe("onboarding counts active goals in the write that creates one", () => {
  beforeEach(() => {
    freezeClock();
    vi.mocked(buildPath).mockClear();
  });

  it("allows only one of two simultaneous Free starts for the last slot and charges only that one", async () => {
    const day = await setup({ following: 2 });
    const before = await versions(day);

    const results = await Promise.all([
      createPathOnboardingGoals({ goals: [draft()] }),
      createPathOnboardingGoals({ goals: [draft({ title: "Learn chemistry" })] }),
    ]);

    expect(buildPath).not.toHaveBeenCalled();
    expect(results.map((result) => result.status).toSorted()).toStrictEqual(["created", "refused"]);

    expect(results.find((result) => result.status === "refused")).toStrictEqual(FREE_LIMIT_REFUSAL);

    const created = results.flatMap((result) => (result.status === "created" ? result.goals : []));

    const active = await prisma.orm.public.Goal.where({
      status: "active",
      userId: day.user.id,
    }).all();

    expect(active.map((goal) => goal.id).toSorted()).toStrictEqual(
      [...day.followed, ...created].map((goal) => goal.id).toSorted(),
    );

    await expect(
      countRows(
        prisma.orm.public.Plan.where((row) =>
          row.goal.some((entry) => entry.userId.eq(day.user.id)),
        ),
      ),
    ).resolves.toBe(2);

    await expect(countGoalClaims(day.user.id)).resolves.toBe(1);

    await expect(
      prisma.orm.public.UserLearningProfile.where({ userId: day.user.id }).firstOrThrow(),
    ).resolves.toMatchObject({ activeGoalId: created[0]?.id });

    await expect(versions(day)).resolves.toStrictEqual(before);
  });

  it("keeps both simultaneous goals available to Plus", async () => {
    const day = await setup({ plus: true });

    const results = await Promise.all([
      createPathOnboardingGoals({ goals: [draft()] }),
      createPathOnboardingGoals({ goals: [draft({ title: "Learn chemistry" })] }),
    ]);

    expect(results.map((result) => result.status)).toStrictEqual(["created", "created"]);

    await expect(
      countRows(prisma.orm.public.Goal.where({ status: "active", userId: day.user.id })),
    ).resolves.toBe(2);
  });

  it("keeps active goals on sign-in and limits the next start and resume", async () => {
    const [account, guest] = await Promise.all([full(), userFixture()]);
    const moved = await goalFixture({ userId: guest.id });

    await Promise.all([
      found(prisma.orm.public.User.where({ id: guest.id }).updateAll({ isAnonymous: true })),
      learningProfileFixture({ activeGoalId: moved.id, userId: guest.id }),
      planFixture({ goalId: moved.id }),
    ]);

    await linkGuestAccount({ account: account.user, guestUserId: guest.id });

    await expect(createPathOnboardingGoals({ goals: [draft()] })).resolves.toStrictEqual(
      FREE_LIMIT_REFUSAL,
    );

    await expect(
      createPathOnboardingGoals({ goals: [draft()], pauseGoalId: account.goal.id }),
    ).resolves.toStrictEqual(FREE_LIMIT_REFUSAL);

    const [list, allowance] = await Promise.all([listCurrentUserGoalPaths(), getAllowance()]);

    expect(allowance?.activeGoals).toStrictEqual({ limit: 3, used: 4 });
    expect(list?.activeGoalId).toBe(moved.id);

    expect(list?.goals.map((goal) => goal.id).toSorted()).toStrictEqual(
      [account.goal, ...account.followed, moved].map((goal) => goal.id).toSorted(),
    );

    await updatePathGoal({ goalId: moved.id, input: { status: "paused" } });

    await expect(
      updatePathGoal({ goalId: moved.id, input: { status: "active" } }),
    ).resolves.toStrictEqual({ limit: FREE_LIMIT, status: "limitReached" });

    await expect(statusOf(moved.id)).resolves.toBe("paused");
    await expect(countGoalClaims(account.user.id)).resolves.toBe(0);

    const started = await createPathOnboardingGoals({
      goals: [draft()],
      pauseGoalId: account.goal.id,
    });

    expect(started).toMatchObject({
      goals: [{ isActive: true, status: "active" }],
      status: "created",
    });

    await expect(statusOf(account.goal.id)).resolves.toBe("paused");
    await expect(statusOf(moved.id)).resolves.toBe("paused");
    await expect(getAllowance()).resolves.toMatchObject({ activeGoals: { limit: 3, used: 3 } });
    await expect(countGoalClaims(account.user.id)).resolves.toBe(1);
  });
});

describe("starting a goal at the active-goal limit can pause another to make room", () => {
  beforeEach(() => {
    freezeClock();
  });

  it("pauses the named active goal in the write that creates the new one", async () => {
    const day = await full();

    const before = await versions(day);
    const result = await createPathOnboardingGoals({ goals: [draft()], pauseGoalId: day.goal.id });

    await expect(versions(day)).resolves.toStrictEqual({ inputVersion: before.inputVersion + 1 });

    expect(result).toMatchObject({ goals: [{ isActive: true, status: "active" }], refused: [] });
    await expect(statusOf(day.goal.id)).resolves.toBe("paused");
    await expect(countGoalClaims(day.user.id)).resolves.toBe(1);
  });

  it("keeps the named goal active when a creation cap refuses the start", async () => {
    const day = await full();

    await usageRecordsFixture({
      count: 3,
      createdAt: new Date(),
      kind: "goal",
      userId: day.user.id,
    });

    await expect(
      createPathOnboardingGoals({ goals: [draft()], pauseGoalId: day.goal.id }),
    ).resolves.toStrictEqual({
      refused: [
        {
          decision: {
            limit: { limit: 3, period: "day", resource: "goal", tier: "free" },
            status: "limitReached",
          },
          index: 0,
        },
      ],
      status: "refused",
    });

    await expect(statusOf(day.goal.id)).resolves.toBe("active");
    await expect(countRows(prisma.orm.public.Goal.where({ userId: day.user.id }))).resolves.toBe(3);
  });

  it("refuses at the limit without a goal to pause, charging nothing", async () => {
    const day = await full();

    await expect(createPathOnboardingGoals({ goals: [draft()] })).resolves.toStrictEqual(
      FREE_LIMIT_REFUSAL,
    );

    await expect(statusOf(day.goal.id)).resolves.toBe("active");
    await expect(countGoalClaims(day.user.id)).resolves.toBe(0);
  });

  it.each<{ name: string; other: (userId: string) => Promise<Goal> }>([
    { name: "another learner's active goal", other: otherLearnersGoal },
    {
      name: "a goal already paused",
      other: async (userId) => goalFixture({ status: "paused", userId }),
    },
    { name: "an explanation", other: async (userId) => goalFixture({ kind: "explain", userId }) },
  ])("pauses nothing and refuses at the limit when it names $name", async ({ other }) => {
    const day = await full();
    const named = await other(day.user.id);

    await expect(
      createPathOnboardingGoals({ goals: [draft()], pauseGoalId: named.id }),
    ).resolves.toStrictEqual(FREE_LIMIT_REFUSAL);

    await expect(statusOf(day.goal.id)).resolves.toBe("active");
    await expect(statusOf(named.id)).resolves.toBe(named.status);
    await expect(countGoalClaims(day.user.id)).resolves.toBe(0);
  });
});
