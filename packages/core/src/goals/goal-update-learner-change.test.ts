import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { readPlanVersion } from "../plans/_test-utils/read-plan-version";
import { updatePathGoal } from "./update-path-goal";

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ details: {}, timezone: "UTC", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);
  return { goal, plan, user };
}

async function activeGoal(userId: string) {
  const profile = foundRow(await db.query.userLearningProfiles.findFirst({ where: { userId } }));
  return profile.activeGoalId;
}

describe("goal metadata plan marks", () => {
  it("marks visible metadata once without invalidating plan inputs, and rolls back a replay", async () => {
    const fixture = await setup();
    const before = await readPlanVersion(fixture);
    const input = { title: "Understand gravity" };

    await expect(updatePathGoal({ goalId: fixture.goal.id, input })).resolves.toMatchObject({
      goal: input,
      status: "updated",
    });

    const expected = { inputVersion: before.inputVersion };

    await expect(readPlanVersion(fixture)).resolves.toStrictEqual(expected);

    await updatePathGoal({ goalId: fixture.goal.id, input });

    await expect(readPlanVersion(fixture)).resolves.toStrictEqual(expected);
  });

  it("invalidates plan inputs when the goal's learner details change", async () => {
    const fixture = await setup();
    const before = await readPlanVersion(fixture);

    await expect(
      updatePathGoal({ goalId: fixture.goal.id, input: { details: { placementDeclined: true } } }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readPlanVersion(fixture)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 1,
    });
  });

  it("commits the status and active-profile move once across concurrent completions", async () => {
    const fixture = await setup();
    const next = await goalFixture({ userId: fixture.user.id });
    const before = await readPlanVersion(fixture);

    const results = await Promise.all(
      Array.from({ length: 3 }, () =>
        updatePathGoal({ goalId: fixture.goal.id, input: { status: "completed" } }),
      ),
    );

    expect(results).toMatchObject(
      Array.from({ length: 3 }, () => ({ goal: { status: "completed" }, status: "updated" })),
    );

    await expect(activeGoal(fixture.user.id)).resolves.toBe(next.id);

    await expect(readPlanVersion(fixture)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 1,
    });
  });

  it("does not mark an unauthorized goal update", async () => {
    const fixture = await setup();
    const stranger = await userFixture();
    const before = await readPlanVersion(fixture);
    mockSession(stranger.id);

    await expect(
      updatePathGoal({ goalId: fixture.goal.id, input: { title: "Someone else's change" } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(readPlanVersion(fixture)).resolves.toStrictEqual(before);
  });
});
