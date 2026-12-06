import { prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { changeGoalPlan } from "../plans/change-goal-plan";
import { createGoalPlan } from "../plans/create-goal-plan";
import { getTodayStudySession } from "./_test-utils/open-today";

const NOW = new Date("2026-09-30T12:00:00Z");

async function todayMinutes(goalId: string) {
  const result = await getTodayStudySession({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected a session, got ${result.status}`);
  }

  return { id: result.session.id, minutes: result.session.minutes.planned };
}

describe("today's session after a plan change", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("takes the new daily time in place when the learner hasn't started it", async () => {
    const user = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 40 }] });

    const { goal } = await unplannedGoalFixture({
      dailyMinutes: 15,
      settings: { startDate: "2026-09-30" },
      timezone: "UTC",
      userId: user.id,
    });

    await Promise.all([
      createGoalPlan({ goalId: goal.id, graph: library.graph }),
      learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    ]);

    mockSession(user.id);

    const before = await todayMinutes(goal.id);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ kind: "setDailyMinutes", minutes: 60 }], timeZone: "UTC" },
    });

    const after = await todayMinutes(goal.id);

    expect(after.id).toBe(before.id);
    expect(after.minutes).toBeGreaterThan(before.minutes);
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(1);
  });
});
