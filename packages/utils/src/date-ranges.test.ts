import { describe, expect, it, vi } from "vitest";
import { calculateDateRanges } from "./date-ranges";

function eod(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
}

describe(calculateDateRanges, () => {
  it("returns current and previous month for 'month' period in March", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 2, 15)));

    const ranges = calculateDateRanges("month", 0);

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 2, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 2, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 1, 15));

    vi.useRealTimers();
  });

  it("caps previous.end at previous period boundary when current elapsed exceeds it", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 2, 30)));

    const ranges = calculateDateRanges("month", 0);

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 2, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 2, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 1, 28));

    vi.useRealTimers();
  });

  it("returns offset month for 'month' period with offset=1", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 2, 15)));

    const ranges = calculateDateRanges("month", 1);

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 1, 28));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2026, 0, 31));

    vi.useRealTimers();
  });

  it("returns correct year ranges in March", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 2, 15)));

    const ranges = calculateDateRanges("year", 0);

    expect(ranges.current.start).toStrictEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(ranges.current.end).toStrictEqual(eod(2026, 11, 31));
    expect(ranges.previous.start).toStrictEqual(new Date(Date.UTC(2025, 0, 1)));
    expect(ranges.previous.end).toStrictEqual(eod(2025, 2, 15));

    vi.useRealTimers();
  });
});
