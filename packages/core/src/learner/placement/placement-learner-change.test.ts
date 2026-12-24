import { found, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { finishGoalPlacement } from "./finish-goal-placement";

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ details: { subject: "Physics" }, userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  mockSession(user.id);
  return { goal, plan, user };
}

async function versions(fixture: Awaited<ReturnType<typeof setup>>) {
  const plan = await prisma.orm.public.Plan.where({ id: fixture.plan.id }).firstOrThrow();
  return { inputVersion: plan.inputVersion };
}

function decline(goalId: string) {
  return finishGoalPlacement({ goalId, input: { fromScratch: true } });
}

describe("declined placement writes", () => {
  it("marks the choice and plan inputs once, keeping a repeated choice unchanged", async () => {
    const fixture = await setup();
    const before = await versions(fixture);

    await expect(decline(fixture.goal.id)).resolves.toMatchObject({ status: "ready" });

    await expect(
      prisma.orm.public.Goal.where({ id: fixture.goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ details: { placementDeclined: true, subject: "Physics" } });

    const changed = { inputVersion: before.inputVersion + 1 };

    await expect(versions(fixture)).resolves.toStrictEqual(changed);

    await decline(fixture.goal.id);

    await expect(versions(fixture)).resolves.toStrictEqual(changed);
  });

  it("does not mark a goal the caller does not own", async () => {
    const fixture = await setup();
    const stranger = await userFixture();
    const before = await versions(fixture);
    mockSession(stranger.id);

    await expect(decline(fixture.goal.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(versions(fixture)).resolves.toStrictEqual(before);
  });

  it("reads the current details after the marker and commits one choice in a race", async () => {
    const fixture = await setup();
    const before = await versions(fixture);

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        found(
          tx.orm.public.Goal.where({ id: fixture.goal.id }).updateAll({
            details: { subject: "Physics", updatedBeforeDecline: true },
          }),
        ),
      userId: fixture.user.id,
    });

    const pid = await holder.pid;
    const declines = Promise.all([decline(fixture.goal.id), decline(fixture.goal.id)]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      holder.release();
      await Promise.all([holder.done, declines]);
    }

    await expect(versions(fixture)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 1,
    });

    await expect(
      prisma.orm.public.Goal.where({ id: fixture.goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      details: { placementDeclined: true, subject: "Physics", updatedBeforeDecline: true },
    });
  });
});
