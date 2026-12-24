import { db, eq, tables } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { PATH_NOW, pathGoalFixture, pick } from "../../stops/_test-utils/path-goal";
import { playLesson, startedStop } from "../../stops/_test-utils/play-stop";
import { getToday } from "./get-today";
import { todayViewSchema } from "./today-contract";

describe(getToday, () => {
  it("reads what's next, the day's missions, the week and the goal's measure without writing", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);
    const { chapters, goal, lessons } = await pathGoalFixture();
    const before = await countDatabaseStatements(() => getToday({ goalId: goal.id }));

    expect(before.writes).toBe(0);

    if (before.result.status !== "ready") {
      throw new Error(`Expected Today, got ${before.result.status}`);
    }

    const { today } = before.result;

    expect(todayViewSchema.parse(today)).toMatchObject({ userId: goal.userId });

    expect(today).toMatchObject({
      exam: null,
      goal: { id: goal.id, kind: "learn" },
      lessonStatus: Object.fromEntries(lessons.slice(0, 3).map((lesson) => [lesson.id, "ready"])),
      next: { nextKey: `lesson:${pick(lessons, 0).id}`, status: "study" },
      notice: null,
      progress: { lessons: { done: 0, total: 9 }, measure: "lessons", value: 0 },
      week: { daysStudied: 0, today: "2026-09-30" },
    });

    expect(today.missions.length).toBeGreaterThan(0);

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, 0).id}` });

    await playLesson({
      lessonId: pick(lessons, 0).id,
      steps: pick(pick(chapters, 0).rows, 0).steps,
    });

    const after = await countDatabaseStatements(() => getToday({ goalId: goal.id }));

    expect(after.writes).toBe(0);

    expect(after.result).toMatchObject({
      today: {
        missions: today.missions.map(({ kind }) => ({ kind })),
        next: { nextKey: `lesson:${pick(lessons, 1).id}` },
        progress: { lessons: { done: 1, total: 9 } },
        week: { daysStudied: 1 },
      },
    });
  });

  it("shows onboarding missions instead of the day's, and says the day's start tomorrow once they end", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);
    const { goal } = await pathGoalFixture();
    await db.insert(tables.onboardingMissions).values({ done: ["goal"], userId: goal.userId });

    const read = async () => {
      const result = await getToday({ goalId: goal.id });
      return result.status === "ready" ? result.today : null;
    };

    await expect(read()).resolves.toMatchObject({
      dailyMissionsTomorrow: false,
      missions: [],
      onboardingMissions: { next: { mission: "firstSteps" } },
    });

    await db
      .update(tables.onboardingMissions)
      .set({ resolvedAt: PATH_NOW })
      .where(eq(tables.onboardingMissions.userId, goal.userId));

    await expect(read()).resolves.toMatchObject({
      dailyMissionsTomorrow: true,
      missions: [],
      onboardingMissions: null,
    });

    vi.setSystemTime(new Date(PATH_NOW.getTime() + 86_400_000));
    const tomorrow = await read();

    expect(tomorrow?.dailyMissionsTomorrow).toBe(false);
    expect(tomorrow?.missions.length).toBeGreaterThan(0);
  });

  it("answers preparing while the plan isn't built, and nothing for a goal that isn't the learner's", async () => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);
    const { goal, plan } = await pathGoalFixture();
    const other = await pathGoalFixture({ signIn: false });

    await expect(getToday({ goalId: other.goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await db.delete(tables.planItems).where(eq(tables.planItems.planId, plan.id));

    await expect(getToday({ goalId: goal.id })).resolves.toMatchObject({
      goal: { id: goal.id },
      status: "preparing",
    });
  });
});
