import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { day, enemBiologyGoal, setClock } from "./_test-utils/enem-biology";
import { unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getPathBasesAdvice } from "./get-bases-advice";

describe(getPathBasesAdvice, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    setClock(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("recommends for the learner's own plan only", async () => {
    const built = await enemBiologyGoal({ days: 30 });
    mockSession(built.user.id);
    await createGoalPath({ goalId: built.goal.id, graph: built.graph });

    await expect(getPathBasesAdvice(built.goal.id)).resolves.toMatchObject({
      advice: { daysLeft: 30, ready: true },
      status: "ready",
    });

    const other = await userFixture();
    mockSession(other.id);

    await expect(getPathBasesAdvice(built.goal.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("says it isn't ready while the plan is being built", async () => {
    const user = await userFixture();
    const { goal } = await unplannedGoalFixture({ targetDate: day(30), userId: user.id });
    mockSession(user.id);

    await expect(getPathBasesAdvice(goal.id)).resolves.toStrictEqual({
      advice: { daysLeft: null, ready: false, recommended: null },
      status: "ready",
    });
  });
});
