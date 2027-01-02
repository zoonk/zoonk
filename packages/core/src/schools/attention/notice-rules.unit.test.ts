import { addIsoDays } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { noticeAway, noticeFalls, noticeMinimum, noticeNotHandedIn } from "./notice-rules";

const MONDAY = "2026-02-02";
const WEEKS = 9;

const OUT_OF_TEN = {
  better: "higher",
  key: "ten",
  kind: "number",
  max: 10,
  min: 0,
  pass: 6,
  rounding: "nearest",
  step: 0.1,
} as const;

/** Nine weeks of school, with these days away: 0 is the first Monday, 1 its Tuesday, 5 the next Monday. */
function nineWeeks(away: readonly number[]) {
  return Array.from({ length: WEEKS * 5 }, (_, index) => ({
    day: addIsoDays({ day: MONDAY, days: Math.floor(index / 5) * 7 + (index % 5) }),
    isAway: away.includes(index),
  }));
}

function see(math: number[], science: number[]) {
  return noticeFalls({
    scale: OUT_OF_TEN,
    subjects: [
      { key: "math", values: math },
      { key: "science", values: science },
    ],
    termsInYear: 4,
  });
}

const mondays = (count: number) => Array.from({ length: count }, (_, week) => week * 5);

describe("what brings a student to the weekly talk", () => {
  it("says the weekday from the sixth Monday of nine, and nothing for five", () => {
    expect(noticeAway(nineWeeks(mondays(5)))).toBeNull();

    expect(noticeAway(nineWeeks(mondays(6)))).toStrictEqual({
      away: 6,
      is: "awayWeekday",
      of: 9,
      weekday: 1,
    });
  });

  it("says days instead when they're away on every weekday, or most of the last month", () => {
    const last = nineWeeks([]).length;
    const lately = Array.from({ length: 8 }, (_, index) => last - 1 - index);

    expect(noticeAway(nineWeeks(lately))).toStrictEqual({ away: 8, is: "awayOften", of: 20 });
    expect(noticeAway(nineWeeks(lately.slice(1)))).toBeNull();
  });

  it("notices two subjects down two terms in a row with one under the line, and no less", () => {
    expect(see([9, 7.5, 5.9], [9.5, 8, 7.5])).toStrictEqual({
      falls: [
        { from: 9, subjectKey: "math", to: 5.9 },
        { from: 9.5, subjectKey: "science", to: 7.5 },
      ],
      is: "marksFell",
    });

    // Both still pass. Then one fell alone. Then one came back up on the way.
    expect(see([9, 7.5, 6.5], [9.5, 8, 7.5])).toBeNull();
    expect(see([9, 7.5, 5.9], [9.5, 9.6, 7])).toBeNull();
    expect(see([9, 5, 5.9], [9.5, 8, 7.5])).toBeNull();
  });

  it("reads a scale where the lower number is the better one", () => {
    const seen = noticeFalls({
      scale: { ...OUT_OF_TEN, better: "lower", max: 5, min: 1, pass: 3 },
      subjects: [{ key: "sea", values: [2, 2.5, 3.5] }],
      termsInYear: 5,
    });

    expect(seen).toStrictEqual({
      falls: [{ from: 2, subjectKey: "sea", to: 3.5 }],
      is: "marksFell",
    });
  });

  it("counts four things not handed in, and says nothing where no law draws a line", () => {
    expect(noticeNotHandedIn(3)).toBeNull();
    expect(noticeNotHandedIn(4)).toStrictEqual({ count: 4, is: "notHandedIn" });

    expect(
      noticeMinimum({
        missed: 40,
        standing: { canStillMiss: null, least: null, share: 0.5, source: null, status: "fine" },
      }),
    ).toBeNull();
  });
});
