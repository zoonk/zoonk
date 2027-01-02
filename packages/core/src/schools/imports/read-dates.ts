import { toIsoDay } from "@zoonk/utils/calendar-day";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";

export type DayOrder = "dmy" | "mdy" | "ymd";

const MONTHS_IN_A_YEAR = 12;
const LONGEST_MONTH = 31;
const CENTURY = 100;
const OLDEST = 1900;
const ANY_YEAR = 2020;

/** Month names, long and short, in the app's languages. */
const MONTHS: ReadonlyMap<string, number> = new Map(
  SUPPORTED_LOCALES.flatMap((language) =>
    (["long", "short"] as const).flatMap((month) => {
      const format = new Intl.DateTimeFormat(language, { day: "numeric", month, timeZone: "UTC" });

      return Array.from({ length: MONTHS_IN_A_YEAR }, (_, index) => {
        const part = format
          .formatToParts(Date.UTC(ANY_YEAR, index, 1))
          .find(({ type }) => type === "month");

        return [normalizeString(part?.value ?? "").replace(".", ""), index + 1] as const;
      });
    }),
  ).filter(([name]) => /\p{L}/u.test(name)),
);

type DateParts = [first: number, second: number, third: number];

function toDay({ day, month, year }: { day: number; month: number; year: number }): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal && year >= OLDEST ? toIsoDay(date) : null;
}

/** "14" is 2014, and "74" is 1974, since nobody here is born later than today. */
function toYear(year: number, today: string): number {
  const thisYear = Number(today.slice(0, "YYYY".length));

  if (year >= CENTURY) {
    return year;
  }

  const century = thisYear - (thisYear % CENTURY);
  return century + year > thisYear ? century + year - CENTURY : century + year;
}

function toParts(text: string): DateParts | null {
  const match =
    /^(?<first>\d{1,4})[-./\s](?<second>\d{1,2})[-./\s](?<third>\d{1,4})(?:[T\s].*)?$/u.exec(text);

  const { first, second, third } = match?.groups ?? {};
  return first && second && third ? [Number(first), Number(second), Number(third)] : null;
}

function readNamedMonth(text: string, today: string): string | null {
  const words = normalizeString(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

  const month = words.map((word) => MONTHS.get(word)).find((number) => number !== undefined);
  const [first, second] = words.filter((word) => /^\d+$/u.test(word)).map(Number);

  if (!month || first === undefined || second === undefined) {
    return null;
  }

  const [day, year] = first > CENTURY ? [second, first] : [first, second];
  return toDay({ day, month, year: toYear(year, today) });
}

function isProof(day: number, month: number): boolean {
  return day > MONTHS_IN_A_YEAR && day <= LONGEST_MONTH && month <= MONTHS_IN_A_YEAR;
}

/** The order this column's own dates prove, or the place's when none of them does. */
export function findDayOrder(texts: string[], usual: DayOrder): DayOrder | "mixed" {
  const parts = texts.flatMap((text) => {
    const found = toParts(text);
    return found && found[0] < CENTURY ? [found] : [];
  });

  const isDayFirst = parts.some(([first, second]) => isProof(first, second));
  const isMonthFirst = parts.some(([first, second]) => isProof(second, first));

  if (isDayFirst && isMonthFirst) {
    return "mixed";
  }

  if (isDayFirst || isMonthFirst) {
    return isDayFirst ? "dmy" : "mdy";
  }

  return usual;
}

/** How a place writes its dates, from what every browser and server already knows. */
export function getUsualDayOrder({
  country,
  language,
}: {
  country: string;
  language: string;
}): DayOrder {
  const [first] = new Intl.DateTimeFormat(`${language}-${country.slice(0, 2)}`, {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  })
    .formatToParts(0)
    .flatMap(({ type }) => (type === "literal" ? [] : [type]));

  if (first === "month") {
    return "mdy";
  }

  return first === "year" ? "ymd" : "dmy";
}

function toOrder([first, second]: DateParts, order: DayOrder | "mixed"): "dmy" | "mdy" | null {
  if (first > MONTHS_IN_A_YEAR || second > MONTHS_IN_A_YEAR || first === second) {
    return first > MONTHS_IN_A_YEAR ? "dmy" : "mdy";
  }

  if (order === "mixed") {
    return null;
  }

  return order === "mdy" ? "mdy" : "dmy";
}

/** Null when it isn't a day someone was born, or it could be two different days. */
export function readBirthDate({
  order,
  text,
  today,
}: {
  order: DayOrder | "mixed";
  text: string;
  today: string;
}): string | null {
  const joined = /^(?<year>(?:19|20)\d{2})(?<month>\d{2})(?<day>\d{2})$/u.exec(text)?.groups;

  const parts = joined
    ? ([Number(joined.year), Number(joined.month), Number(joined.day)] satisfies DateParts)
    : toParts(text);

  if (!parts) {
    const named = readNamedMonth(text, today);
    return named && named <= today ? named : null;
  }

  const [first, second, third] = parts;

  if (first >= CENTURY) {
    const day = toDay({ day: third, month: second, year: first });
    return day && day <= today ? day : null;
  }

  const found = toOrder(parts, order);

  if (!found) {
    return null;
  }

  const [day, month] = found === "dmy" ? [first, second] : [second, first];
  const date = toDay({ day, month, year: toYear(third, today) });
  return date && date <= today ? date : null;
}
