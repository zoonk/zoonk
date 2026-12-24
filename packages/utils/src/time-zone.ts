import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";

const DATE_PARTS = { day: "numeric", month: "numeric", year: "numeric" } as const;

const DATE_TIME_PARTS = {
  ...DATE_PARTS,
  hour: "numeric",
  hourCycle: "h23",
  minute: "numeric",
  second: "numeric",
} as const;

const HOUR_PARTS = { hour: "numeric", hourCycle: "h23" } as const;

/** A zone id arrives in a cookie and is valid in any casing, so a cache of them has to stay bounded. */
const MAX_CACHED_ZONES = 1024;

function formatterCache(options: Intl.DateTimeFormatOptions) {
  const formatters = new Map<string, Intl.DateTimeFormat>();

  return (timeZone: string): Intl.DateTimeFormat => {
    const cached = formatters.get(timeZone);

    if (cached) {
      return cached;
    }

    const formatter = new Intl.DateTimeFormat("en", { ...options, timeZone });

    if (formatters.size >= MAX_CACHED_ZONES) {
      formatters.clear();
    }

    formatters.set(timeZone, formatter);
    return formatter;
  };
}

const dateFormatter = formatterCache(DATE_PARTS);
const dateTimeFormatter = formatterCache(DATE_TIME_PARTS);
const hourFormatter = formatterCache(HOUR_PARTS);

function getNumericDatePart({
  dateParts,
  type,
}: {
  dateParts: Intl.DateTimeFormatPart[];
  type: "day" | "hour" | "minute" | "month" | "second" | "year";
}): number {
  return Number(dateParts.find((part) => part.type === type)?.value);
}

/** The zone's calendar date as a UTC-midnight Date, the way Postgres date columns read. */
export function getDateInTimeZone({ date, timeZone }: { date: Date; timeZone: string }): Date {
  const dateParts = dateFormatter(timeZone).formatToParts(date);

  return new Date(
    Date.UTC(
      getNumericDatePart({ dateParts, type: "year" }),
      getNumericDatePart({ dateParts, type: "month" }) - 1,
      getNumericDatePart({ dateParts, type: "day" }),
    ),
  );
}

/** `hourCycle: "h23"` keeps midnight at 0, not 24. */
export function getHourInTimeZone({ date, timeZone }: { date: Date; timeZone: string }): number {
  const hour = hourFormatter(timeZone)
    .formatToParts(date)
    .find((part) => part.type === "hour")?.value;

  return Number(hour);
}

export function getTimeZoneOffsetMs({ date, timeZone }: { date: Date; timeZone: string }): number {
  const dateParts = dateTimeFormatter(timeZone).formatToParts(date);

  const wallClock = Date.UTC(
    getNumericDatePart({ dateParts, type: "year" }),
    getNumericDatePart({ dateParts, type: "month" }) - 1,
    getNumericDatePart({ dateParts, type: "day" }),
    getNumericDatePart({ dateParts, type: "hour" }),
    getNumericDatePart({ dateParts, type: "minute" }),
    getNumericDatePart({ dateParts, type: "second" }),
  );

  return wallClock - Math.floor(date.getTime() / MS_PER_SECOND) * MS_PER_SECOND;
}

/** The window must exceed every UTC offset, including UTC+14. */
const MAX_OFFSET_HOURS = 15;
const MAX_OFFSET_MS = MAX_OFFSET_HOURS * MS_PER_HOUR;

/** No zone changes twice within this scan interval. */
const SCAN_STEP_MINUTES = 15;
const SCAN_STEP_MS = SCAN_STEP_MINUTES * MS_PER_MINUTE;

function getLocalDateMs(ms: number, timeZone: string): number {
  return getDateInTimeZone({ date: new Date(ms), timeZone }).getTime();
}

/** Repeated midnights use their first occurrence; historical offsets may require second-level precision. */
function findFirstInstantOfDay(day: number, timeZone: string): Date {
  let before = day - MAX_OFFSET_MS - SCAN_STEP_MS;
  let onDay = before + SCAN_STEP_MS;

  while (getLocalDateMs(onDay, timeZone) < day) {
    before = onDay;
    onDay += SCAN_STEP_MS;
  }

  while (onDay - before > MS_PER_SECOND) {
    const middle = Math.floor((before + onDay) / 2 / MS_PER_SECOND) * MS_PER_SECOND;

    if (getLocalDateMs(middle, timeZone) >= day) {
      onDay = middle;
    } else {
      before = middle;
    }
  }

  return new Date(onDay);
}

/** localDate is a UTC-midnight label; returns the first real instant of that local date, including skipped/repeated midnights. */
export function getStartOfLocalDay({
  localDate,
  timeZone,
}: {
  localDate: Date;
  timeZone: string;
}): Date {
  const day = localDate.getTime();
  const offset = getTimeZoneOffsetMs({ date: localDate, timeZone });
  const start = day - offset;

  const isSteady =
    getTimeZoneOffsetMs({ date: new Date(day - MAX_OFFSET_MS), timeZone }) === offset &&
    getTimeZoneOffsetMs({ date: new Date(start), timeZone }) === offset;

  return isSteady ? new Date(start) : findFirstInstantOfDay(day, timeZone);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    dateFormatter(timeZone);
    return timeZone.length > 0;
  } catch {
    return false;
  }
}

export function getLocalTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** A zone as people call it ("Brasilia Time"), or its id when the language has no name for it. */
export function getTimeZoneName({
  locale,
  timeZone,
}: {
  locale: string;
  timeZone: string;
}): string {
  const name = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "longGeneric" })
    .formatToParts()
    .find((part) => part.type === "timeZoneName");

  return name?.value ?? timeZone;
}

/** "GMT-3": how far a clock is from the others beside it, on that day. */
export function getTimeZoneOffsetName({
  date,
  timeZone,
}: {
  date: Date;
  timeZone: string;
}): string {
  const offset = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName");

  return offset?.value ?? timeZone;
}

/** Written by the browser on every page, so the next request's server render draws in its zone. */
export const TIME_ZONE_COOKIE = "tz";

export const IP_TIME_ZONE_HEADER = "x-vercel-ip-timezone";

/** The browser's own zone, else the one Vercel guesses from the address (a VPN's), else `fallback`. */
export function pickTimeZone({
  cookie,
  fallback,
  header,
}: {
  cookie: string | null | undefined;
  fallback: string;
  header: string | null | undefined;
}): string {
  return [cookie, header].find((zone) => zone && isValidTimeZone(zone)) ?? fallback;
}
