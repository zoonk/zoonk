import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { updatePathGoal } from "./update-path-goal";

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
    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    const result = await updatePathGoal({
      goalId: goal.id,
      input: { displayName: "Night school" },
    });

    expect(result).toMatchObject({
      goal: { displayName: "Night school", title: goal.title },
      status: "updated",
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ displayName: "Night school", title: goal.title });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(before);
  });

  it("marks the learner's plans changed with a source or calendar change, and not on a no-op", async () => {
    const { goal, plan, user } = await signedInGoal();
    const { plan: otherPlan } = await unplannedGoalFixture({ userId: user.id });
    const input = { details: { placementDeclined: true }, timeZone: "America/Sao_Paulo" };

    await expect(updatePathGoal({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "updated",
    });

    const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(saved.inputVersion).toBeGreaterThan(plan.inputVersion);

    await expect(
      db.query.plans.findFirst({ where: { id: otherPlan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: otherPlan.inputVersion + 1 });

    await expect(updatePathGoal({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "updated",
    });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: saved.inputVersion });
  });

  it("saves the learner's time zone and keeps the plan on the undated path", async () => {
    const { goal, plan } = await setup();

    await expect(
      updatePathGoal({ goalId: goal.id, input: { timeZone: "Pacific/Kiritimati" } }),
    ).resolves.toMatchObject({ status: "updated" });

    const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(saved.inputsKey).toMatch(/^stages:/u);

    await expect(db.query.goals.findFirst({ where: { id: goal.id } })).resolves.toMatchObject({
      timezone: "Pacific/Kiritimati",
    });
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

    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetRegion: "AR" } }),
    ).resolves.toMatchObject({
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

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(before);
  });

  it("refuses a date on a goal that isn't an exam", async () => {
    const { goal } = await setup();

    await expect(
      updatePathGoal({ goalId: goal.id, input: { targetDate: "2020-09-01" } }),
    ).resolves.toStrictEqual({ error: "notExam", status: "invalid" });
  });

  it("pauses and resumes, counting the free plan's three active goals", async () => {
    const { goal, user } = await setup();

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

    await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, other.id));
    vi.setSystemTime(new Date("2020-10-06T12:00:00Z"));

    const resumed = await updatePathGoal({ goalId: goal.id, input: { status: "active" } });

    expect(resumed).toMatchObject({ goal: { status: "active" }, status: "updated" });
  });

  it("moves the tabs to another active goal when the shown one is archived", async () => {
    const { goal, user } = await signedInGoal();
    const other = await goalFixture({ userId: user.id });

    await updatePathGoal({ goalId: goal.id, input: { status: "archived" } });

    const profile = foundRow(
      await db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }),
    );

    expect(profile.activeGoalId).toBe(other.id);
  });

  it("keeps the last finished plan in the tabs until there is a paused goal to resume", async () => {
    const { goal, user } = await signedInGoal();
    await goalFixture({ status: "completed", userId: user.id });
    await updatePathGoal({ goalId: goal.id, input: { status: "completed" } });

    const profile = () =>
      db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow);

    await expect(profile()).resolves.toMatchObject({ activeGoalId: goal.id });

    const paused = await goalFixture({ status: "paused", userId: user.id });
    await updatePathGoal({ goalId: goal.id, input: { status: "archived" } });

    await expect(profile()).resolves.toMatchObject({ activeGoalId: paused.id });
  });

  it('sends "Goal Reached" once when the learner completes a goal', async () => {
    const { goal, user } = await signedInGoal();

    await db
      .update(tables.goals)
      .set({ createdAt: new Date("2020-09-18T12:00:00Z") })
      .where(eq(tables.goals.id, goal.id));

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
