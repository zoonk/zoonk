import { describe, expect, it } from "vitest";
import {
  getContributionCalendarDateRange,
  getContributionCalendarDates,
} from "./contribution-calendar";

describe(getContributionCalendarDates, () => {
  it("returns every UTC date in an inclusive contribution range", () => {
    expect(
      getContributionCalendarDates({
        endDate: new Date("2026-07-23T00:00:00.000Z"),
        startDate: new Date("2026-07-21T00:00:00.000Z"),
      }),
    ).toStrictEqual([
      new Date("2026-07-21T00:00:00.000Z"),
      new Date("2026-07-22T00:00:00.000Z"),
      new Date("2026-07-23T00:00:00.000Z"),
    ]);
  });
});

describe(getContributionCalendarDateRange, () => {
  it("uses the current date in a timezone ahead of UTC", () => {
    const range = getContributionCalendarDateRange({
      now: new Date("2026-07-23T18:30:00.000Z"),
      timeZone: "Pacific/Kiritimati",
    });

    expect(range).toStrictEqual({
      endDate: new Date("2026-07-24T00:00:00.000Z"),
      startDate: new Date("2025-07-20T00:00:00.000Z"),
    });
  });

  it("uses the current date in a timezone behind UTC", () => {
    const range = getContributionCalendarDateRange({
      now: new Date("2026-07-23T02:30:00.000Z"),
      timeZone: "America/Los_Angeles",
    });

    expect(range).toStrictEqual({
      endDate: new Date("2026-07-22T00:00:00.000Z"),
      startDate: new Date("2025-07-20T00:00:00.000Z"),
    });
  });
});
