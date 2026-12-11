import { getFormattingLocale } from "./locale";

export const DEFAULT_PROGRESS_LOOKBACK_DAYS = 90;

const APP_LAUNCH_YEAR = 2025;
const DECEMBER_INDEX = 11;
const LAST_DAY_OF_DECEMBER = 31;
const END_OF_DAY_HOURS = 23;
const END_OF_DAY_MINUTES = 59;
const END_OF_DAY_SECONDS = 59;
const END_OF_DAY_MS = 999;

export type HistoryPeriod = "all" | "month" | "year";

type DateRange = { start: Date; end: Date };
type DateRanges = { current: DateRange; previous: DateRange };

function endOfDay(date: Date): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      END_OF_DAY_HOURS,
      END_OF_DAY_MINUTES,
      END_OF_DAY_SECONDS,
      END_OF_DAY_MS,
    ),
  );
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

function getRangesForPeriod(period: HistoryPeriod, now: Date, offset: number): DateRanges {
  if (period === "month") {
    return getMonthDateRanges(now, offset);
  }

  return getYearDateRanges(now, offset);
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

function getFullPeriodDateRanges({
  now,
  offset,
  period,
}: {
  now: Date;
  offset: number;
  period: HistoryPeriod;
}): DateRanges {
  if (period === "all") {
    return getAllDateRanges(now);
  }

  return getRangesForPeriod(period, now, offset);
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
  const ranges = getFullPeriodDateRanges({ now: today, offset, period });

  if (period === "all" || offset !== 0) {
    return ranges;
  }

  return clampPreviousEnd(ranges, today);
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
