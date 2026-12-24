import { addIsoDays } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { listDueDays } from "./due-days";

/** Four weeks from Monday, September 7, with Friday 11 a holiday. */
const calendar = Array.from({ length: 28 }, (_, index) => {
  const date = addIsoDays({ day: "2026-09-07", days: index });
  const isWeekend = index % 7 > 4;
  return { date, kind: isWeekend ? ("weekend" as const) : ("class" as const) };
}).map((day) => (day.date === "2026-09-11" ? { ...day, kind: "holiday" as const } : day));

describe(listDueDays, () => {
  it("offers the last day of this week and the first of the next, past a holiday", () => {
    expect(listDueDays({ calendar, today: "2026-09-08" })).toStrictEqual([
      "2026-09-10",
      "2026-09-14",
    ]);
  });

  it("offers next week's first and last day once this week is over", () => {
    expect(listDueDays({ calendar, today: "2026-09-10" })).toStrictEqual([
      "2026-09-14",
      "2026-09-18",
    ]);
  });

  it("offers no day once the classes are over", () => {
    expect(listDueDays({ calendar, today: "2026-10-04" })).toStrictEqual([]);
  });
});
