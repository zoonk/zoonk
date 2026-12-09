import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import * as refresh from "../plans/refresh-goal-path";
import { updatePathGoal } from "./update-goal";

/** Before other tests' learning events, so their pace never changes these plans. */
const MONDAY = new Date("2020-09-28T12:00:00Z");

async function signedInGoal() {
  const user = await userFixture();

  const { goal, plan } = await unplannedGoalFixture({
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);

  return { goal, plan, user };
}

async function setup() {
  const [signedIn, library] = await Promise.all([
    signedInGoal(),
    planLibraryFixture({ skills: [{ lessons: 8 }, { lessons: 6 }] }),
  ]);

  await createGoalPath({ goalId: signedIn.goal.id, graph: library.graph });

  return signedIn;
}

describe(updatePathGoal, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MONDAY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renames only the label without rebuilding the plan or owing generation", async () => {
    const { goal, plan } = await setup();
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const renew = vi.spyOn(refresh, "refreshGoalPath");

    const result = await updatePathGoal({
      goalId: goal.id,
      input: { displayName: "Night school" },
    });

    expect(result).toMatchObject({
      change: null,
      goal: { displayName: "Night school", title: goal.title },
      status: "updated",
    });

    expect(renew).not.toHaveBeenCalled();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      displayName: "Night school",
      title: goal.title,
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      before,
    );
  });

  it("marks the learner's plans changed with a source or calendar change, and not on a no-op", async () => {
    const { goal, plan, user } = await signedInGoal();
    const { plan: otherPlan } = await unplannedGoalFixture({ userId: user.id });
    const input = { details: { placementDeclined: true }, timeZone: "America/Sao_Paulo" };

    await expect(updatePathGoal({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "updated",
    });

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(saved.inputVersion).toBeGreaterThan(plan.inputVersion);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { id: otherPlan.id } }),
    ).resolves.toMatchObject({ inputVersion: otherPlan.inputVersion + 1 });

    await expect(updatePathGoal({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "updated",
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: saved.inputVersion,
    });
  });

  it("saves the learner's time zone and keeps the plan on the undated path", async () => {
    const { goal, plan } = await setup();
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    await expect(
      updatePathGoal({ goalId: goal.id, input: { timeZone: "Pacific/Kiritimati" } }),
    ).resolves.toMatchObject({ status: "updated" });

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(saved.version).toBeGreaterThan(before.version);

    expect(saved.inputsKey).toMatch(/^path:/u);

    await expect(prisma.goal.findUnique({ where: { id: goal.id } })).resolves.toMatchObject({
      timezone: "Pacific/Kiritimati",
    });
  });

  it("saves a plan after planner-relevant details change", async () => {
    const { goal, plan } = await setup();
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    await updatePathGoal({ goalId: goal.id, input: { details: { level: "advanced" } } });
    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(saved.inputsKey).toMatch(/^path:/u);
    expect(saved.inputsKey).not.toBe(before.inputsKey);
  });

  it("saves a language goal's country without re-planning, and refuses one its language doesn't list", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 4 }] }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      kind: "language",
      settings: { startDate: "2020-09-28" },
      targetLanguage: "es",
      userId: user.id,
    });

    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const renew = vi.spyOn(refresh, "refreshGoalPath");

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetRegion: "AR" } }),
    ).resolves.toMatchObject({
      change: null,
      goal: { languageFlag: "ar", targetLanguage: "es", targetRegion: "AR" },
      status: "updated",
    });

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetRegion: "PT" } }),
    ).resolves.toStrictEqual({ status: "regionNotOffered" });

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetRegion: null } }),
    ).resolves.toMatchObject({
      goal: { languageFlag: "mx", targetRegion: null },
      status: "updated",
    });

    expect(renew).not.toHaveBeenCalled();

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toStrictEqual(
      before,
    );
  });

  it("refuses a past target date", async () => {
    const { goal } = await setup();

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetDate: "2020-09-01" } }),
    ).resolves.toStrictEqual({ error: "pastDate", status: "invalid" });
  });

  it("pauses and resumes from today, counting the free plan's three active goals", async () => {
    const { goal, plan, user } = await setup();

    await expect(
      updatePathGoal({ goalId: goal.id, input: { status: "paused" } }),
    ).resolves.toMatchObject({ goal: { status: "paused" } });

    const [other] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const blocked = await updatePathGoal({ goalId: goal.id, input: { status: "active" } });

    expect(blocked).toMatchObject({
      limit: { limit: 3, resource: "activeGoals" },
      status: "limitReached",
    });

    await prisma.goal.update({ data: { status: "paused" }, where: { id: other.id } });
    vi.setSystemTime(new Date("2020-10-06T12:00:00Z"));

    const resumed = await updatePathGoal({ goalId: goal.id, input: { status: "active" } });

    expect(resumed).toMatchObject({
      change: { kind: "resumed" },
      goal: { status: "active" },
      status: "updated",
    });

    const first = await prisma.planItem.findFirstOrThrow({
      orderBy: { position: "asc" },
      where: { planId: plan.id, status: "todo" },
    });

    expect(first.scheduledFor?.toISOString().slice(0, 10)).toBe("2020-10-06");
  });

  it("moves the tabs to another active goal when the shown one is archived", async () => {
    const { goal, user } = await signedInGoal();
    const other = await goalFixture({ userId: user.id });

    await updatePathGoal({ goalId: goal.id, input: { status: "archived" } });

    const profile = await prisma.userLearningProfile.findUniqueOrThrow({
      where: { userId: user.id },
    });

    expect(profile.activeGoalId).toBe(other.id);
  });

  it('sends "Goal Reached" once when the learner completes a goal', async () => {
    const { goal, user } = await signedInGoal();

    await prisma.goal.update({
      data: { createdAt: new Date("2020-09-18T12:00:00Z") },
      where: { id: goal.id },
    });

    const flush = runDeferredWork();
    vi.mocked(trackServerEvent).mockClear();

    await updatePathGoal({ goalId: goal.id, input: { status: "completed" } });
    await updatePathGoal({ goalId: goal.id, input: { status: "completed" } });
    await flush();

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        distinctId: user.id,
        name: "Goal Reached",
        properties: { days: 10, goal_id: goal.id },
      }),
    );
  });
});
