import { describe, expect, it } from "vitest";
import { calculateDateRanges } from "./date-ranges";

function eod(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
}

describe(calculateDateRanges, () => {
  it("returns current and previous month for 'month' period in March", () => {
    const ranges = calculateDateRanges({
      offset: 0,
      period: "month",
      today: new Date(Date.UTC(2026, 2, 15)),
    });

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 2, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 2, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 1, 15));
  });

  it("caps previous.end at previous period boundary when current elapsed exceeds it", () => {
    const ranges = calculateDateRanges({
      offset: 0,
      period: "month",
      today: new Date(Date.UTC(2026, 2, 30)),
    });

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 2, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 2, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 1, 28));
  });

  it("returns offset month for 'month' period with offset=1", () => {
    const ranges = calculateDateRanges({
      offset: 1,
      period: "month",
      today: new Date(Date.UTC(2026, 2, 15)),
    });

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 1, 28));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 0, 31));
  });

  it("returns correct year ranges in March", () => {
    const ranges = calculateDateRanges({
      offset: 0,
      period: "year",
      today: new Date(Date.UTC(2026, 2, 15)),
    });

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 11, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2025, 0, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2025, 2, 15));
  });
});
