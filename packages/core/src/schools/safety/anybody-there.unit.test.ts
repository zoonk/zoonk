import { describe, expect, it } from "vitest";
import { isAnybodyThere } from "./anybody-there";

const day = { events: [], holiday: null, term: null, title: null };

/** A Monday with classes, then a holiday. */
const calendar = [
  { ...day, date: "2026-09-07", kind: "class" as const },
  { ...day, date: "2026-09-08", kind: "holiday" as const },
];

const isThere = (now: string) =>
  isAnybodyThere({
    calendar,
    now: new Date(now),
    quiet: { from: "20:00", to: "07:00" },
    timeZone: "America/Chicago",
  });

describe(isAnybodyThere, () => {
  it("is true in the middle of a day with classes, by the school's own clock", () => {
    expect(isThere("2026-09-07T15:00:00Z")).toBe(true);
  });

  it("is false at night and on a day without classes, so a child isn't left waiting", () => {
    expect(isThere("2026-09-08T02:30:00Z")).toBe(false);
    expect(isThere("2026-09-08T15:00:00Z")).toBe(false);
    expect(isThere("2026-12-25T15:00:00Z")).toBe(false);
  });
});
