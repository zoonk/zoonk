import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import {
  getDateInTimeZone,
  getDayStartInTimeZone,
  getHourInTimeZone,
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

describe(getDayStartInTimeZone, () => {
  it.each([
    { day: "2026-12-11", expected: "2026-12-11T03:00:00.000Z", timeZone: "Etc/GMT+3" },
    { day: "2026-12-11", expected: "2026-12-10T15:00:00.000Z", timeZone: "Asia/Tokyo" },
    { day: "2026-03-29", expected: "2026-03-29T00:00:00.000Z", timeZone: "Europe/Lisbon" },
    { day: "2026-03-30", expected: "2026-03-29T23:00:00.000Z", timeZone: "Europe/Lisbon" },
  ])("starts $day at local midnight in $timeZone", ({ day, expected, timeZone }) => {
    const start = getDayStartInTimeZone({ day: new Date(`${day}T00:00:00.000Z`), timeZone });

    expect(start).toStrictEqual(new Date(expected));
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
