import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getLearningActivity, getStudiedActivity } from "./get-learning-activity";
import { getRequestProgressDateContext } from "./get-request-date-context";

const CURRENT_DATE = new Date("2025-01-10T00:00:00Z");
const NEXT_DATE = new Date("2025-01-11T00:00:00Z");

function mockCurrentDate(currentDate: Date) {
  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate,
    currentInstant: currentDate,
    timeZone: "UTC",
  });
}

describe("authenticated users", () => {
  it("lights the calendar on every learning day with its study time, the same days the lifetime total counts", async () => {
    const [user, otherUser] = await Promise.all([userFixture(), userFixture()]);
    mockSession(user.id);
    mockCurrentDate(CURRENT_DATE);

    await dailyProgressFixtureMany([
      {
        date: new Date("2024-01-01T00:00:00Z"),
        lessonsCompleted: 1,
        timeSpentSeconds: 60,
        userId: user.id,
      },
      {
        date: new Date("2025-01-05T00:00:00Z"),
        lessonsCompleted: 3,
        timeSpentSeconds: 120,
        userId: user.id,
      },
      { date: new Date("2025-01-06T00:00:00Z"), timeSpentSeconds: 30, userId: user.id },
      {
        date: new Date("2025-01-07T00:00:00Z"),
        lessonsCompleted: 2,
        timeSpentSeconds: 300,
        userId: user.id,
      },
      {
        date: new Date("2025-01-08T00:00:00Z"),
        lessonsCompleted: 2,
        timeSpentSeconds: 45,
        userId: user.id,
      },
      { date: new Date("2025-01-09T00:00:00Z"), lessonsCompleted: 1, userId: user.id },
      {
        date: new Date("2025-01-05T00:00:00Z"),
        lessonsCompleted: 5,
        timeSpentSeconds: 600,
        userId: otherUser.id,
      },
    ]);

    const result = await getLearningActivity();

    expect(result).toMatchObject({
      learningDays: 5,
      totalLearningSeconds: 555,
      totalLessonCompletions: 9,
    });

    expect(
      result?.days.find((day) => day.date.getTime() === new Date("2025-01-05T00:00:00Z").getTime()),
    ).toStrictEqual({
      date: new Date("2025-01-05T00:00:00Z"),
      lessonCompletions: 3,
      timeSpentSeconds: 120,
    });

    expect(
      result?.days.find((day) => day.date.getTime() === new Date("2025-01-06T00:00:00Z").getTime()),
    ).toStrictEqual({
      date: new Date("2025-01-06T00:00:00Z"),
      lessonCompletions: 0,
      timeSpentSeconds: 0,
    });

    expect(
      result?.days.find((day) => day.date.getTime() === new Date("2025-01-07T00:00:00Z").getTime()),
    ).toStrictEqual({
      date: new Date("2025-01-07T00:00:00Z"),
      lessonCompletions: 2,
      timeSpentSeconds: 300,
    });

    expect(
      result?.days.find((day) => day.date.getTime() === new Date("2025-01-09T00:00:00Z").getTime()),
    ).toStrictEqual({
      date: new Date("2025-01-09T00:00:00Z"),
      lessonCompletions: 1,
      timeSpentSeconds: 0,
    });

    const { result: studied, writes } = await countDatabaseStatements(getStudiedActivity);

    expect(writes).toBe(0);
    expect(studied?.activity.days).toContainEqual({ date: new Date("2025-01-06"), studied: false });
    expect(studied?.activity.days).toContainEqual({ date: new Date("2025-01-09"), studied: true });
    expect(studied?.activity.days.filter((day) => day.studied)).toHaveLength(4);

    expect(result?.days.filter((day) => day.lessonCompletions > 0)).toHaveLength(4);

    expect(result?.days.some((day) => day.date < new Date("2024-01-07T00:00:00Z"))).toBe(false);
  });

  it("uses the learner-local completion date near the server day boundary", async () => {
    const user = await userFixture();
    mockSession(user.id);
    mockCurrentDate(NEXT_DATE);

    await dailyProgressFixtureMany([
      { date: new Date("2025-01-11T00:00:00Z"), lessonsCompleted: 1, userId: user.id },
    ]);

    const result = await getLearningActivity();

    expect(result?.days.at(-1)).toStrictEqual({
      date: new Date("2025-01-11T00:00:00Z"),
      lessonCompletions: 1,
      timeSpentSeconds: 0,
    });
  });
});
