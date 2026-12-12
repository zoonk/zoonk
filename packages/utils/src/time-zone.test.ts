import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import {
  getDateInTimeZone,
  getHourInTimeZone,
  getStartOfLocalDay,
  getTimeZoneOffsetMs,
  isValidTimeZone,
  pickTimeZone,
} from "./time-zone";

describe(isValidTimeZone, () => {
  it.each(["UTC", "America/Los_Angeles"])("accepts IANA timezone %s", (timeZone) => {
    expect(isValidTimeZone(timeZone)).toBe(true);
  });

  it.each(["", "not/a-timezone"])("rejects invalid timezone %s", (timeZone) => {
    expect(isValidTimeZone(timeZone)).toBe(false);
  });
});

describe(getDateInTimeZone, () => {
  it.each([
    {
      expected: "2026-07-13T00:00:00.000Z",
      now: "2026-07-12T12:00:00.000Z",
      timeZone: "Pacific/Kiritimati",
    },
    {
      expected: "2026-07-11T00:00:00.000Z",
      now: "2026-07-12T02:00:00.000Z",
      timeZone: "America/Los_Angeles",
    },
  ])("returns the UTC date label for $timeZone", ({ expected, now, timeZone }) => {
    expect(getDateInTimeZone({ date: new Date(now), timeZone })).toStrictEqual(new Date(expected));
  });
});

describe(getHourInTimeZone, () => {
  it.each([
    { expected: 19, now: "2026-07-12T02:00:00.000Z", timeZone: "America/Los_Angeles" },
    { expected: 2, now: "2026-07-12T12:00:00.000Z", timeZone: "Pacific/Kiritimati" },
    { expected: 23, now: "2026-03-02T02:59:00.000Z", timeZone: "America/Sao_Paulo" },
  ])("returns the local hour in $timeZone", ({ expected, now, timeZone }) => {
    expect(getHourInTimeZone({ date: new Date(now), timeZone })).toBe(expected);
  });
});

describe(getTimeZoneOffsetMs, () => {
  it.each([
    { expected: -3 * MS_PER_HOUR, now: "2026-07-12T12:00:00.000Z", timeZone: "America/Sao_Paulo" },
    { expected: 9 * MS_PER_HOUR, now: "2026-07-12T12:00:00.000Z", timeZone: "Asia/Tokyo" },
    { expected: MS_PER_HOUR, now: "2026-07-12T12:00:00.000Z", timeZone: "Europe/Lisbon" },
    { expected: 0, now: "2026-01-12T12:00:00.000Z", timeZone: "Europe/Lisbon" },
  ])("reads how far $timeZone is ahead of UTC on $now", ({ expected, now, timeZone }) => {
    expect(getTimeZoneOffsetMs({ date: new Date(now), timeZone })).toBe(expected);
  });
});

describe(getStartOfLocalDay, () => {
  it("starts a day at its local midnight", () => {
    expect(
      getStartOfLocalDay({
        localDate: new Date("2026-03-10T00:00:00.000Z"),
        timeZone: "America/Sao_Paulo",
      }).toISOString(),
    ).toBe("2026-03-10T03:00:00.000Z");
  });

  it("starts a day after a daylight-saving change at its own midnight", () => {
    // New York springs forward at 02:00 on March 8: March 9 starts at midnight EDT.
    expect(
      getStartOfLocalDay({
        localDate: new Date("2026-03-09T00:00:00.000Z"),
        timeZone: "America/New_York",
      }).toISOString(),
    ).toBe("2026-03-09T04:00:00.000Z");
  });

  it("starts a day whose midnight the clocks skip at its first hour", () => {
    // Havana goes from March 7 23:59:59 straight to March 8 01:00 (UTC−4).
    expect(
      getStartOfLocalDay({
        localDate: new Date("2026-03-08T00:00:00.000Z"),
        timeZone: "America/Havana",
      }).toISOString(),
    ).toBe("2026-03-08T05:00:00.000Z");
  });

  it("starts a day the clocks go back across at its first midnight, not its second", () => {
    // Casey's March 5, 2010 began at 13:00Z (UTC+11); at 15:00Z it went back to March 4 23:00 (UTC+8).
    expect(
      getStartOfLocalDay({
        localDate: new Date("2010-03-05T00:00:00.000Z"),
        timeZone: "Antarctica/Casey",
      }).toISOString(),
    ).toBe("2010-03-04T13:00:00.000Z");
  });
});

describe(pickTimeZone, () => {
  const fallback = "Etc/GMT+3";

  it("takes the zone the browser wrote over the one Vercel guessed from the address", () => {
    expect(pickTimeZone({ cookie: "Pacific/Kiritimati", fallback, header: "Europe/Berlin" })).toBe(
      "Pacific/Kiritimati",
    );
  });

  it("uses the address's zone when the browser hasn't written one or wrote one that isn't a zone", () => {
    expect(pickTimeZone({ cookie: undefined, fallback, header: "Asia/Tokyo" })).toBe("Asia/Tokyo");

    expect(pickTimeZone({ cookie: "Mars/Olympus", fallback, header: "Asia/Tokyo" })).toBe(
      "Asia/Tokyo",
    );

    expect(pickTimeZone({ cookie: "", fallback, header: "Asia/Tokyo" })).toBe("Asia/Tokyo");
  });

  it("falls back when neither the browser nor the address gives a zone", () => {
    expect(pickTimeZone({ cookie: undefined, fallback, header: null })).toBe(fallback);
  });
});
