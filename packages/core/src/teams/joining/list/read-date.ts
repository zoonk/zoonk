import { toIsoDay } from "@zoonk/utils/calendar-day";

const LAST_DAY = 31;
const COUNTRIES_MONTH_FIRST: ReadonlySet<string> = new Set(["US", "PH", "PR"]);
const MONTHS = 12;

export type DateOrder = "dayFirst" | "monthFirst";

function splitDate(text: string): [number, number, number] | null {
  const [first = "", second = "", third = ""] = text.split(/[-/.\s]/u);
  const parts = [first, second, third].map(Number);
  const [one = Number.NaN, two = Number.NaN, three = Number.NaN] = parts;
  return parts.every((part) => Number.isInteger(part) && part > 0) ? [one, two, three] : null;
}

/** 3/4 is March or April by the country, unless another line of the list settles it. */
export function findDateOrder(texts: readonly (string | null)[], country: string): DateOrder {
  const dates = texts.flatMap((text) => {
    const parts = text ? splitDate(text) : null;
    return parts ? [parts] : [];
  });

  if (dates.some(([first]) => first > MONTHS && first <= LAST_DAY)) {
    return "dayFirst";
  }

  if (dates.some(([, second]) => second > MONTHS && second <= LAST_DAY)) {
    return "monthFirst";
  }

  return COUNTRIES_MONTH_FIRST.has(country) ? "monthFirst" : "dayFirst";
}

const CENTURY = 100;
const THIS_CENTURY = 2000;
const FIRST_YEAR = 1950;

export function readDate(text: string | null, order: DateOrder): string | null {
  const parts = text ? splitDate(text.split(/[T ]/u)[0] ?? text) : null;

  if (!parts) {
    return null;
  }

  const [first, second, third] = parts;

  const [year, month, day] =
    first > CENTURY
      ? [first, second, third]
      : [third, ...(order === "dayFirst" ? [second, first] : [first, second])];

  const fullYear = (year ?? 0) < CENTURY ? THIS_CENTURY + (year ?? 0) : (year ?? 0);
  const date = new Date(Date.UTC(fullYear, (month ?? 0) - 1, day));

  return fullYear >= FIRST_YEAR &&
    date.getUTCMonth() === (month ?? 0) - 1 &&
    date.getUTCDate() === day
    ? toIsoDay(date)
    : null;
}
