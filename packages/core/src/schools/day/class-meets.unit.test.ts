import { describe, expect, it } from "vitest";
import { buildCalendar } from "../places/calendar";
import { openYear } from "../places/open-year";
import { type YearRules } from "../places/year-schema";
import { listMeetings } from "./class-meets";

const opened = openYear({
  code: "default",
  dates: { ends: "2027-06-30", starts: "2026-09-02" },
  year: 2026,
});

if (!opened.ok) {
  throw new Error(opened.issues.join(", "));
}

const rules: YearRules = {
  ...opened.rules,
  days: [
    { date: "2026-09-04", kind: "no-class", title: "Storm" },
    { date: "2026-09-12", kind: "make-up" },
  ],
};

const NINE = { ends: "09:50", starts: "09:00" };
const TEN = { ends: "10:50", starts: "10:00" };

function meetingsOn(
  date: string,
  { cycle = rules.cycle, meets }: { cycle?: YearRules["cycle"]; meets: unknown },
) {
  const own = { ...rules, cycle };

  return listMeetings({
    calendar: buildCalendar({ grade: "6", rules: own }),
    date,
    meets,
    rules: own,
  });
}

describe("when a class meets", () => {
  it("keeps A and B days taking turns over a storm and a weekend", () => {
    const cycle = { by: "classDay", days: 2 } as const;

    const meets = [
      { day: 1, ...NINE },
      { day: 2, ...TEN },
    ];

    const on = (date: string) => meetingsOn(date, { cycle, meets });

    expect(on("2026-09-02")).toStrictEqual([NINE]);
    expect(on("2026-09-03")).toStrictEqual([TEN]);
    expect(on("2026-09-04")).toStrictEqual([]);
    expect(on("2026-09-07")).toStrictEqual([NINE]);
  });

  it("tells the first week of two from the second, from the week the year starts in", () => {
    const cycle = { by: "week", weeks: 2 } as const;

    const meets = [
      { day: 3, ...NINE },
      { day: 10, ...TEN },
    ];

    expect(meetingsOn("2026-09-02", { cycle, meets })).toStrictEqual([NINE]);
    expect(meetingsOn("2026-09-09", { cycle, meets })).toStrictEqual([TEN]);
    expect(meetingsOn("2026-09-16", { cycle, meets })).toStrictEqual([NINE]);
  });

  it("still meets when nobody wrote a time, or on a Saturday that makes up for a storm", () => {
    const untimed = [{ ends: null, starts: null }];

    expect(meetingsOn("2026-09-07", { meets: [] })).toStrictEqual(untimed);
    expect(meetingsOn("2026-09-12", { meets: [{ day: 1, ...NINE }] })).toStrictEqual(untimed);
    expect(meetingsOn("2026-09-13", { meets: [] })).toStrictEqual([]);
    expect(meetingsOn("2026-09-08", { meets: [{ day: 1, ...NINE }] })).toStrictEqual([]);
  });
});
