import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getRequestProgressDateContext } from "./get-request-date-context";
import { getStudiedToday } from "./get-studied-today";

const CURRENT_DATE = new Date("2026-07-12T00:00:00Z");
const YESTERDAY = new Date("2026-07-11T00:00:00Z");
const STUDY_SECONDS = 300;

function mockCurrentDate() {
  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: CURRENT_DATE,
    currentInstant: CURRENT_DATE,
    timeZone: "UTC",
  });
}

describe(getStudiedToday, () => {
  it("is true only once the learner finished an activity on their current day", async () => {
    const [studied, yesterdayOnly, timeOnly] = await Promise.all([
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    mockCurrentDate();

    await dailyProgressFixtureMany([
      { date: CURRENT_DATE, lessonsCompleted: 1, userId: studied.id },
      { date: YESTERDAY, lessonsCompleted: 1, userId: yesterdayOnly.id },
      { date: CURRENT_DATE, timeSpentSeconds: STUDY_SECONDS, userId: timeOnly.id },
    ]);

    mockSession(studied.id);

    await expect(getStudiedToday()).resolves.toBe(true);

    mockSession(yesterdayOnly.id);

    await expect(getStudiedToday()).resolves.toBe(false);

    mockSession(timeOnly.id);

    await expect(getStudiedToday()).resolves.toBe(false);
  });
});
