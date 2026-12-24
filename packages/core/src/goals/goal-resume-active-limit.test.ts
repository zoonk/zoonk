import { type Goal, and, countRows, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdLearnerLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { createPathOnboardingGoals } from "../view-models/onboarding/create-onboarding-goals";
import { updatePathGoal } from "./update-path-goal";

const MONDAY = new Date("2020-09-28T12:00:00Z");
const A_WEEK_LATER = new Date("2020-10-06T12:00:00Z");
const ANY_STATEMENT = /./u;

async function goalFor({ ready, userId }: { ready: boolean; userId: string }): Promise<Goal> {
  const { goal } = await unplannedGoalFixture({ settings: { startDate: "2020-09-28" }, userId });

  if (ready) {
    const library = await planLibraryFixture({ skills: [{ lessons: 4 }] });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
  }

  return goal;
}

/** A Free learner with two other active goals, so one of the three slots is free. */
async function pausedGoals({ count, ready }: { count: number; ready: boolean }) {
  const user = await userFixture();
  mockSession(user.id);

  const goals = await Promise.all(
    Array.from({ length: count }, () => goalFor({ ready, userId: user.id })),
  );

  await learningProfileFixture({ activeGoalId: goals[0]?.id, userId: user.id });

  await Promise.all(
    goals.map((goal) => updatePathGoal({ goalId: goal.id, input: { status: "paused" } })),
  );

  await Promise.all([goalFixture({ userId: user.id }), goalFixture({ userId: user.id })]);

  vi.setSystemTime(A_WEEK_LATER);

  return { goals, user };
}

function countActive(userId: string) {
  return countRows(
    prisma.orm.public.Goal.where((row) =>
      and(row.kind.neq("explain"), row.status.eq("active"), row.userId.eq(userId)),
    ),
  );
}

/** What a refused update must leave as it was; marks from other writes may move `inputVersion`. */
async function readGoalAndPlan(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();

  const { inputVersion: _, ...plan } = await prisma.orm.public.Plan.where({ goalId })
    .include("changes")
    .include("items")
    .firstOrThrow();

  return { goal, plan };
}

/** Each writer passes any check made before the lock, then waits on it behind the ones before. */
async function queueBehindLearnerLock<T>(userId: string, writes: (() => Promise<T>)[]) {
  const holder = holdLearnerLock({ userId });
  const pid = await holder.pid;

  const started = await writes.reduce<Promise<Promise<T>[]>>(async (previous, write, index) => {
    const queued = await previous;
    const writing = write();
    void writing.catch(() => null);
    await waitForBlockedStatement(pid, ANY_STATEMENT, index + 1);
    return [...queued, writing];
  }, Promise.resolve([]));

  holder.release();
  await holder.done;

  return Promise.all(started);
}

describe("resuming a goal claims the active slot under the learner lock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([{ ready: false }, { ready: true }])(
    "lets one of two simultaneous resumes take the one free slot (ready plan: $ready)",
    async ({ ready }) => {
      const { goals, user } = await pausedGoals({ count: 2, ready });

      const results = await queueBehindLearnerLock(
        user.id,
        goals.map((goal) => () => updatePathGoal({ goalId: goal.id, input: { status: "active" } })),
      );

      expect(results.map((result) => result.status)).toStrictEqual(["updated", "limitReached"]);

      expect(results[1]).toStrictEqual({
        limit: { limit: 3, period: "total", resource: "activeGoals", tier: "free" },
        status: "limitReached",
      });

      await expect(countActive(user.id)).resolves.toBe(3);
    },
  );

  it("keeps both a new goal and a resumed plan when there is room for both", async () => {
    const { goals, user } = await pausedGoals({ count: 1, ready: true });
    const pausedId = goals[0]?.id ?? "";

    const other = await prisma.orm.public.Goal.where({
      status: "active",
      userId: user.id,
    }).firstOrThrow();

    await updatePathGoal({ goalId: other.id, input: { status: "archived" } });

    const [created, resumed] = await queueBehindLearnerLock<{ status: string }>(user.id, [
      () =>
        createPathOnboardingGoals({
          goals: [{ kind: "learn", language: "en", prompt: "Learn chemistry", title: "Chemistry" }],
        }),
      () => updatePathGoal({ goalId: pausedId, input: { status: "active" } }),
    ]);

    expect(created).toMatchObject({ status: "created" });
    expect(resumed).toMatchObject({ goal: { id: pausedId, status: "active" }, status: "updated" });
    await expect(countActive(user.id)).resolves.toBe(3);

    await expect(readGoalAndPlan(pausedId)).resolves.toMatchObject({
      goal: { status: "active" },
      plan: { items: expect.arrayContaining([expect.objectContaining({ kind: "lesson" })]) },
    });
  });

  it.each([false, true])(
    "refuses a resume once a goal created first takes the free slot (ready plan: %s)",
    async (ready) => {
      const { goals, user } = await pausedGoals({ count: 1, ready });
      const [paused] = goals;

      const [created, resumed] = await queueBehindLearnerLock<{ status: string }>(user.id, [
        () =>
          createPathOnboardingGoals({
            goals: [
              { kind: "learn", language: "en", prompt: "Learn chemistry", title: "Chemistry" },
            ],
          }),
        () => updatePathGoal({ goalId: paused?.id ?? "", input: { status: "active" } }),
      ]);

      expect(created).toMatchObject({ status: "created" });
      expect(resumed).toMatchObject({ status: "limitReached" });
      await expect(countActive(user.id)).resolves.toBe(3);
    },
  );

  it.each<{ input: Omit<Parameters<typeof updatePathGoal>[0]["input"], "status">; ready: boolean }>(
    [
      { input: { displayName: "Changed" }, ready: false },
      { input: { details: { reason: "Travel" }, timeZone: "America/Sao_Paulo" }, ready: false },
      { input: { displayName: "Changed" }, ready: true },
      { input: { details: { reason: "Travel" }, timeZone: "America/Sao_Paulo" }, ready: true },
    ],
  )(
    "changes nothing when a resume with $input is refused (ready plan: $ready)",
    async ({ input, ready }) => {
      const { goals, user } = await pausedGoals({ count: 2, ready });
      const [first, second] = goals;
      const before = await readGoalAndPlan(second?.id ?? "");

      const [resumed, refused] = await queueBehindLearnerLock(user.id, [
        () => updatePathGoal({ goalId: first?.id ?? "", input: { status: "active" } }),
        () => updatePathGoal({ goalId: second?.id ?? "", input: { ...input, status: "active" } }),
      ]);

      expect(resumed).toMatchObject({ status: "updated" });
      expect(refused).toMatchObject({ status: "limitReached" });
      await expect(readGoalAndPlan(second?.id ?? "")).resolves.toStrictEqual(before);
    },
  );
});
