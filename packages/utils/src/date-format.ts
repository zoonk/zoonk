import { MS_PER_DAY } from "@zoonk/utils/date";
import { isInAnotherYear } from "./calendar-day";
import { getFormattingLocale } from "./locale";

/**
 * Where a date sits decides how it's written, so a screen asks by role and every screen writes it
 * one way: a data row or a facts line ("Nov 14"), a sentence ("November 14"), a month in either
 * ("Jan", "January"), a year alone ("2031"), a weekday's name, or a chart's axis in figures
 * ("11/14", "14/11"), whose year the chart sets on a line of its own.
 */
export type DateRole =
  | "axis"
  | "row"
  | "rowMonth"
  | "sentence"
  | "sentenceMonth"
  | "weekday"
  | "year";

export type DateFormat = {
  role?: DateRole;
  /** The day's weekday before it: "Tue, Nov 17" in a row, "Tuesday, November 17" in a sentence. */
  weekday?: boolean;
  /** Left out, a date carries its year only in another calendar year than today's. */
  year?: "always" | "never";
};

/** Narrower than `Intl.DateTimeFormatOptions`, so next-intl's formatter takes it too. */
type IsoDateOptions = {
  day?: "numeric";
  month?: "long" | "numeric" | "short";
  timeZone: "UTC";
  weekday?: "long" | "short";
  year?: "numeric";
};

const ROLE_OPTIONS: Record<DateRole, Omit<IsoDateOptions, "timeZone">> = {
  axis: { day: "numeric", month: "numeric" },
  row: { day: "numeric", month: "short" },
  rowMonth: { month: "short" },
  sentence: { day: "numeric", month: "long" },
  sentenceMonth: { month: "long" },
  weekday: { weekday: "long" },
  year: { year: "numeric" },
};

const ROW_ROLES = new Set<DateRole>(["row", "rowMonth"]);

function showsYear({
  isoDate,
  role,
  today,
  year,
}: {
  isoDate: string;
  role: DateRole;
  today: string;
  year: DateFormat["year"];
}): boolean {
  if (role === "weekday" || role === "axis" || year === "never") {
    return false;
  }

  return year === "always" || isInAnotherYear({ isoDate, today });
}

/** A calendar day ("2027-11-14") is drawn at UTC midnight, so no viewer's zone moves it. */
export function getIsoDateOptions({
  isoDate,
  role = "row",
  today,
  weekday = false,
  year,
}: DateFormat & { isoDate: string; today: string }): IsoDateOptions {
  return {
    ...ROLE_OPTIONS[role],
    ...(weekday && { weekday: ROW_ROLES.has(role) ? ("short" as const) : ("long" as const) }),
    ...(showsYear({ isoDate, role, today, year }) && { year: "numeric" as const }),
    timeZone: "UTC",
  };
}

/** A range of calendar days, such as a week: both ends carry the year when either is in another year. */
function getIsoRangeOptions({
  end,
  start,
  today,
  year,
}: {
  end: string;
  start: string;
  today: string;
  year?: "always" | "never";
}): IsoDateOptions {
  const withYear =
    year !== "never" &&
    (year === "always" || [start, end].some((isoDate) => isInAnotherYear({ isoDate, today })));

  return { ...ROLE_OPTIONS.row, timeZone: "UTC", ...(withYear && { year: "numeric" as const }) };
}

export function isoDateToUtc(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function getDateFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`;
  const cached = formatters.get(key);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat(getFormattingLocale(locale), options);
  formatters.set(key, formatter);
  return formatter;
}

export function formatIsoDate({
  locale,
  ...date
}: DateFormat & { isoDate: string; locale: string; today: string }): string {
  return getDateFormatter(locale, getIsoDateOptions(date)).format(isoDateToUtc(date.isoDate));
}

/** Node and browsers disagree on the space around a range's dash or before PM, and React won't hydrate over it. */
const THIN_SPACES = /[\u2009\u202F]/gu;

/**
 * A timetable's hour ("13:30") as the language writes it. From 7:00 to 18:59 no two hours look alike, so
 * AM and PM go; an evening class keeps them.
 */
export function formatClockTime({ locale, time }: { locale: string; time: string }): string {
  const isDaytime = time >= "07:00" && time < "19:00";

  return getDateFormatter(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
    .formatToParts(new Date(`1970-01-01T${time}:00Z`))
    .filter(({ type }) => type !== "dayPeriod" || !isDaytime)
    .map(({ value }) => value)
    .join("")
    .replaceAll(THIN_SPACES, " ")
    .trim();
}

export function formatIsoDateRange({
  locale,
  ...range
}: {
  end: string;
  locale: string;
  start: string;
  today: string;
  year?: "always" | "never";
}): string {
  const formatter = getDateFormatter(locale, getIsoRangeOptions(range));

  // Asked for a range across New Year's, `formatRange` adds the years whatever its options say.
  if (range.year === "never" && isInAnotherYear({ isoDate: range.end, today: range.start })) {
    return [range.start, range.end]
      .map((day) => formatter.format(isoDateToUtc(day)))
      .join("\u00A0– ");
  }

  return formatter
    .formatRange(isoDateToUtc(range.start), isoDateToUtc(range.end))
    .replaceAll(THIN_SPACES, " ");
}

/** The same date in its parts, for a screen that sets one of them apart (a big month, a small year). */
export function getIsoDateParts({
  locale,
  ...date
}: DateFormat & { isoDate: string; locale: string; today: string }): Intl.DateTimeFormatPart[] {
  return getDateFormatter(locale, getIsoDateOptions(date)).formatToParts(
    isoDateToUtc(date.isoDate),
  );
}

/**
 * A month and its year for a screen that sets the year apart, in the language's order: the year as
 * the language writes it alone ("2026", "2026년", "2026年") and the gap beside it are the small part,
 * with a word that joins the month to it ("dez. de 2026").
 */
export function getMonthYearParts({
  isoDate,
  locale,
}: {
  isoDate: string;
  locale: string;
}): { small: boolean; text: string }[] {
  const text = formatIsoDate({ isoDate, locale, role: "rowMonth", today: isoDate, year: "always" });
  const year = formatIsoDate({ isoDate, locale, role: "year", today: isoDate });
  const at = text.indexOf(year);

  if (at === -1) {
    return [{ small: false, text }];
  }

  const monthAlone = formatIsoDate({ isoDate, locale, role: "rowMonth", today: isoDate });
  const before = text.slice(0, at).trimEnd();

  const joinsYear =
    before.startsWith(monthAlone) && /^\s+\p{L}+$/u.test(before.slice(monthAlone.length));

  const month = joinsYear ? monthAlone : before;
  const rest = text.slice(at + year.length).trimStart();

  return [
    { small: false, text: month },
    { small: true, text: text.slice(month.length, text.length - rest.length) },
    { small: false, text: rest },
  ].filter((part) => part.text !== "");
}

const REFERENCE_SUNDAY = Date.parse("2023-01-01T00:00:00Z");

/** A weekday's name from its number, Sunday 0: "Tuesday", "Tue" or "T". */
export function formatWeekdayName({
  locale,
  weekday,
  width = "long",
}: {
  locale: string;
  weekday: number;
  width?: "long" | "narrow" | "short";
}): string {
  return getDateFormatter(locale, { timeZone: "UTC", weekday: width }).format(
    new Date(REFERENCE_SUNDAY + weekday * MS_PER_DAY),
  );
}

/** A clock hour in the language's own cycle ("6 AM", "06"), read in UTC so no server zone moves it. */
export function getHourFormatter(locale: string): Intl.DateTimeFormat {
  return getDateFormatter(locale, { hour: "numeric", timeZone: "UTC" });
}

/** A stored time of day ("13:30") on a clock, in the language's own cycle ("1:30 PM", "13:30"). */
export function formatTimeOfDay({ locale, time }: { locale: string; time: string }): string {
  return getDateFormatter(locale, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    new Date(`1970-01-01T${time}:00.000Z`),
  );
}

/** "today" for 0 and "tomorrow" for 1, as the language says them in the middle of a line. */
export function formatNearDay({ days, locale }: { days: number; locale: string }): string {
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
}
