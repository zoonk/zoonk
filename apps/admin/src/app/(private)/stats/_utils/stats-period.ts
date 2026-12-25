import { formatDayRange } from "@/lib/format";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  type HistoryPeriod,
  calculateDateRanges,
  formatPeriodLabel,
} from "@zoonk/utils/date-ranges";
import { validateOffset } from "@zoonk/utils/number";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

const CUSTOM_PERIOD_MAX_DAILY_DAYS = 62;
const END_OF_DAY_HOURS = 23;
const END_OF_DAY_MINUTES = 59;
const END_OF_DAY_SECONDS = 59;
const END_OF_DAY_MS = 999;

export type AdminStatsPeriod = "all" | "custom" | "month" | "year";

type StatsSearchParams = {
  end?: string | string[];
  offset?: string | string[];
  period?: string | string[];
  start?: string | string[];
  timeZone: string;
};

function parseAdminStatsPeriod(value: string): AdminStatsPeriod {
  if (value === "month" || value === "year" || value === "all" || value === "custom") {
    return value;
  }

  return "year";
}

/** Strict UTC dates, so links read the same for admins in every time zone. */
function parseCustomDate(value: string | string[] | undefined): Date | undefined {
  const scalarValue = Array.isArray(value) ? value[0] : value;

  if (!scalarValue || !/^\d{4}-\d{2}-\d{2}$/u.test(scalarValue)) {
    return undefined;
  }

  const date = new Date(`${scalarValue}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || toIsoDay(date) !== scalarValue) {
    return undefined;
  }

  return date;
}

function getEndOfDay(date: Date): Date {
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

/** Current-period charts stop at today instead of plotting future buckets as zeroes. */
function getChartEnd({ end, today }: { end: Date; today: Date }): Date {
  const endOfToday = getEndOfDay(today);
  return end < endOfToday ? end : endOfToday;
}

function getCustomDateRanges({ end, start }: { end: Date; start: Date }) {
  const currentEnd = getEndOfDay(end);
  const duration = currentEnd.getTime() - start.getTime() + 1;
  const previousEnd = new Date(start.getTime() - 1);
  const previousStart = new Date(previousEnd.getTime() - duration + 1);

  return {
    current: { end: currentEnd, start },
    previous: { end: previousEnd, start: previousStart },
  };
}

function getCustomChartPeriod({ end, start }: { end: Date; start: Date }): HistoryPeriod {
  const durationDays = Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
  return durationDays <= CUSTOM_PERIOD_MAX_DAILY_DAYS ? "month" : "year";
}

function getValidCustomRange({
  end,
  start,
  today,
}: {
  end: string | string[] | undefined;
  start: string | string[] | undefined;
  today: Date;
}) {
  const parsedEnd = parseCustomDate(end);
  const parsedStart = parseCustomDate(start);

  if (!parsedEnd || !parsedStart || parsedStart > parsedEnd || parsedEnd > today) {
    return;
  }

  return { end: parsedEnd, start: parsedStart };
}

/**
 * Periods are calendar days in the staff zone, as UTC-midnight Dates, and `today` is that zone's;
 * `timeZone` goes with them so timestamp reads can find where those days start.
 */
export async function getStatsPeriod(params: StatsSearchParams) {
  const { timeZone } = params;
  const today = getDateInTimeZone({ date: await getRequestInstant(), timeZone });
  const requestedPeriod = parseAdminStatsPeriod(String(params.period ?? "year"));
  const customRange = getValidCustomRange({ end: params.end, start: params.start, today });

  if (requestedPeriod === "custom" && customRange) {
    const ranges = getCustomDateRanges(customRange);

    return {
      ...ranges,
      chartEnd: getChartEnd({ end: ranges.current.end, today }),
      chartPeriod: getCustomChartPeriod(customRange),
      comparisonLabel: "vs previous period",
      offset: 0,
      period: requestedPeriod,
      periodLabel: formatDayRange(customRange),
      timeZone,
      today,
    };
  }

  const period = requestedPeriod === "custom" ? "year" : requestedPeriod;
  const offset = validateOffset(params.offset);
  const { current, previous } = calculateDateRanges({ offset, period, today });

  return {
    chartEnd: getChartEnd({ end: current.end, today }),
    chartPeriod: period,
    comparisonLabel: getComparisonLabel(period),
    current,
    offset,
    period,
    periodLabel: formatPeriodLabel(current.start, current.end, period, "en"),
    previous,
    timeZone,
    today,
  };
}

function getComparisonLabel(period: HistoryPeriod): string {
  if (period === "month") {
    return "vs last month";
  }

  if (period === "year") {
    return "vs last year";
  }

  return "";
}

export function buildStatsPeriodQuery(statsPeriod: StatsPeriod): string {
  if (statsPeriod.period === "custom") {
    return buildCustomPeriodQuery(statsPeriod.current);
  }

  const entries: [string, string][] = [
    ["period", statsPeriod.period],
    ...getOffsetQueryEntries(statsPeriod),
  ];

  return new URLSearchParams(entries).toString();
}

function getOffsetQueryEntries(statsPeriod: StatsPeriod): [string, string][] {
  return statsPeriod.offset > 0 ? [["offset", statsPeriod.offset.toString()]] : [];
}

export function buildCustomPeriodQuery({ end, start }: { end: Date; start: Date }): string {
  return new URLSearchParams([
    ["period", "custom"],
    ["start", toIsoDay(start)],
    ["end", toIsoDay(end)],
  ]).toString();
}

export type StatsPeriod = Awaited<ReturnType<typeof getStatsPeriod>>;
