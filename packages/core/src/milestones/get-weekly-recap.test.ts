import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getStudiedWeeklyRecap, getWeeklyRecap } from "./get-weekly-recap";

const MONDAY = new Date("2026-10-12T00:00:00Z");
const TUESDAY = new Date("2026-10-13T00:00:00Z");
const LAST_WEDNESDAY = new Date("2026-10-07T00:00:00Z");

async function learnerWithGoals() {
  const user = await userFixture();
  mockSession(user.id);

  const [goal, other] = await Promise.all([
    goalFixture({ timezone: "UTC", userId: user.id }),
    goalFixture({ timezone: "UTC", userId: user.id }),
  ]);

  await planFixture({ goalId: goal.id });
  return { goal, other, user };
}

describe(getWeeklyRecap, () => {
  afterEach(() => vi.useRealTimers());

  it("counts the challenges won by the week's end, never a later win, for the week's medal", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const win = (earnedAt: string, key = `trapHunter:${crypto.randomUUID()}`) =>
      milestoneFixture({ earnedAt: new Date(earnedAt), key, userId: user.id });

    await Promise.all([
      win("2026-10-01T12:00:00Z"),
      win("2026-10-14T12:00:00Z"),
      win("2026-10-18T23:59:00Z"),
      win("2026-10-19T00:00:00Z"),
      win("2026-10-14T12:00:00Z", `other-badge-${crypto.randomUUID()}`),
    ]);

    const result = await getWeeklyRecap({ timeZone: "UTC", weekStart: "2026-10-12" });

    if (result.status !== "ready") {
      throw new Error(result.status);
    }

    expect(result.recap.challengeWins).toBe(3);
  });

  it("tells the learner's week, whichever goal they studied and whichever one is open", async () => {
    const { goal, other, user } = await learnerWithGoals();

    await Promise.all([
      learningEventFixture({ goalId: other.id, localDate: TUESDAY, userId: user.id }),
      dailyProgressFixtureMany([
        {
          correctAnswers: 2,
          date: LAST_WEDNESDAY,
          lessonsCompleted: 1,
          timeSpentSeconds: 300,
          userId: user.id,
        },
        {
          correctAnswers: 3,
          date: MONDAY,
          incorrectAnswers: 2,
          lessonsCompleted: 1,
          timeSpentSeconds: 630,
          userId: user.id,
        },
        {
          correctAnswers: 4,
          date: TUESDAY,
          lessonsCompleted: 3,
          timeSpentSeconds: 20,
          userId: user.id,
        },
      ]),
    ]);

    const expected = {
      recap: {
        comparison: { days: 1, minutes: 5, questions: 7 },
        lastWeek: { averageMinutes: 5, daysStudied: [LAST_WEDNESDAY], minutes: 5, questions: 2 },
        week: { averageMinutes: 5, daysStudied: [MONDAY, TUESDAY], minutes: 10, questions: 9 },
      },
      status: "ready",
    };

    await expect(
      getWeeklyRecap({ goalId: goal.id, weekStart: "2026-10-12" }),
    ).resolves.toMatchObject(expected);

    await expect(
      getWeeklyRecap({ timeZone: "UTC", weekStart: "2026-10-12" }),
    ).resolves.toMatchObject(expected);
  });

  it("marks a day studied by what was finished on it, with nothing planned, hit or missed", async () => {
    const { goal, user } = await learnerWithGoals();

    await dailyProgressFixtureMany([
      { date: MONDAY, lessonsCompleted: 1, userId: user.id },
      { date: TUESDAY, timeSpentSeconds: 600, userId: user.id },
    ]);

    const { result, writes } = await countDatabaseStatements(() =>
      getStudiedWeeklyRecap({ goalId: goal.id, weekStart: "2026-10-12" }),
    );

    const days = result.status === "ready" ? result.recap.days : [];

    expect(writes).toBe(0);
    expect(days).toHaveLength(7);
    expect(days[0]).toStrictEqual({ date: MONDAY, studied: true });
    expect(days[1]).toStrictEqual({ date: TUESDAY, studied: false });
    expect(days.filter((day) => day.studied)).toHaveLength(1);
  });

  it("starts on the last finished week only when the learner studied before this one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-20T12:00:00Z"));
    const { goal, user } = await learnerWithGoals();

    await expect(getWeeklyRecap({ goalId: goal.id })).resolves.toMatchObject({
      recap: { weekStart: new Date("2026-10-19T00:00:00Z") },
    });

    await dailyProgressFixtureMany([{ date: MONDAY, lessonsCompleted: 1, userId: user.id }]);

    await expect(getWeeklyRecap({ goalId: goal.id })).resolves.toMatchObject({
      recap: { ready: true, weekStart: MONDAY },
    });
  });
});
