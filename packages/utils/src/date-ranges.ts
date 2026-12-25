import { MS_PER_DAY, toUTCMidnight } from "./date";
import { getFormattingLocale } from "./locale";

export const DEFAULT_PROGRESS_LOOKBACK_DAYS = 90;

const APP_LAUNCH_YEAR = 2025;
const DECEMBER_INDEX = 11;
const LAST_DAY_OF_DECEMBER = 31;

export type HistoryPeriod = "all" | "month" | "year";

type DateRange = { start: Date; end: Date };
type DateRanges = { current: DateRange; previous: DateRange };

export function endOfDay(date: Date): Date {
  return new Date(toUTCMidnight(date).getTime() + MS_PER_DAY - 1);
}

function getMonthDateRanges(now: Date, offset: number): DateRanges {
  const currentStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));

  const currentEnd = endOfDay(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 0)),
  );

  const previousStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset - 1, 1));

  const previousEnd = endOfDay(
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 0)),
  );

  return {
    current: { end: currentEnd, start: currentStart },
    previous: { end: previousEnd, start: previousStart },
  };
}

function getYearDateRanges(now: Date, offset: number): DateRanges {
  const currentYear = now.getUTCFullYear() - offset;
  const currentStart = new Date(Date.UTC(currentYear, 0, 1));

  const currentEnd = endOfDay(
    new Date(Date.UTC(currentYear, DECEMBER_INDEX, LAST_DAY_OF_DECEMBER)),
  );

  const previousStart = new Date(Date.UTC(currentYear - 1, 0, 1));

  const previousEnd = endOfDay(
    new Date(Date.UTC(currentYear - 1, DECEMBER_INDEX, LAST_DAY_OF_DECEMBER)),
  );

  return {
    current: { end: currentEnd, start: currentStart },
    previous: { end: previousEnd, start: previousStart },
  };
}

function getAllDateRanges(now: Date): DateRanges {
  return {
    current: {
      end: endOfDay(new Date(Date.UTC(now.getUTCFullYear(), DECEMBER_INDEX, LAST_DAY_OF_DECEMBER))),
      start: new Date(Date.UTC(APP_LAUNCH_YEAR, 0, 1)),
    },
    previous: { end: new Date(0), start: new Date(0) },
  };
}

function clampPreviousEnd(ranges: DateRanges, now: Date): DateRanges {
  const today = endOfDay(now);
  const elapsedMs = today.getTime() - ranges.current.start.getTime();
  const clampedEnd = new Date(ranges.previous.start.getTime() + elapsedMs);

  return {
    current: ranges.current,
    previous: {
      end: clampedEnd < ranges.previous.end ? clampedEnd : ranges.previous.end,
      start: ranges.previous.start,
    },
  };
}

/**
 * `today` is a calendar day as a UTC-midnight Date, so the caller decides whose day it is. While a
 * period is in progress, the previous range covers the same elapsed duration, so cumulative
 * comparisons stay fair.
 */
export function calculateDateRanges({
  offset,
  period,
  today,
}: {
  offset: number;
  period: HistoryPeriod;
  today: Date;
}): DateRanges {
  if (period === "all") {
    return getAllDateRanges(today);
  }

  const ranges =
    period === "month" ? getMonthDateRanges(today, offset) : getYearDateRanges(today, offset);

  return offset === 0 ? clampPreviousEnd(ranges, today) : ranges;
}

export function formatPeriodLabel(
  periodStart: Date,
  periodEnd: Date,
  period: HistoryPeriod,
  locale: string,
): string {
  if (period === "all") {
    return `${periodStart.getUTCFullYear()} - ${periodEnd.getUTCFullYear()}`;
  }

  if (period === "month") {
    return new Intl.DateTimeFormat(getFormattingLocale(locale), {
      month: "long",
      timeZone: "UTC",
      year: "numeric",
    }).format(periodStart);
  }

  return String(periodStart.getUTCFullYear());
}
