import { addDays, daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { findMonth, readPrintedDay } from "../../proof/_utils/printed-day";
import { normalizeHeader } from "./column-words";
import { type DateOrder, readDate } from "./read-date";

const NUMBERED = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/u;
/** "starts on Monday", "4 de janeiro de 2027". Longer is a note about somebody. */
const MOST_WORDS = 5;
const LAST_DAY = 31;
const A_SUNDAY = new Date("2026-01-04");

const WEEKDAY_BY_WORD: ReadonlyMap<string, number> = new Map(
  SUPPORTED_LOCALES.flatMap((locale) =>
    Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => {
      const name = new Intl.DateTimeFormat(locale, { timeZone: "UTC", weekday: "long" }).format(
        addDays(A_SUNDAY, weekday),
      );

      return [normalizeHeader(name), weekday] as const;
    }),
  ),
);

function findWeekday(text: string): number | null {
  const whole = ` ${normalizeHeader(text)} `;
  const found = [...WEEKDAY_BY_WORD].filter(([word]) => whole.includes(` ${word} `));
  const weekdays = new Set(found.map(([, weekday]) => weekday));
  const [weekday] = weekdays;
  return weekdays.size === 1 ? (weekday ?? null) : null;
}

/** A day as people write one: "11/01/2027", "4 January", "starts Monday". */
export function isDay(cell: string): boolean {
  const text = cell.trim();

  return (
    NUMBERED.test(text) ||
    (text.split(/\s+/u).length <= MOST_WORDS &&
      ((/\d/u.test(text) && findMonth(text) !== null) || findWeekday(text) !== null))
  );
}

/** "4 January" is the nearest one, before today or after. */
function readWithoutYear(text: string, today: Date): string | null {
  const [day, ...others] = [...text.matchAll(/\d+/gu)].map(([number]) => Number(number));
  const month = findMonth(text);

  if (!day || others.length > 0 || day > LAST_DAY || month === null) {
    return null;
  }

  const year = today.getUTCFullYear();

  const [nearest] = [year - 1, year, year + 1]
    .flatMap((some) => readDate(`${some}-${month}-${day}`, "dayFirst") ?? [])
    .toSorted(
      (a, b) =>
        Math.abs(daysBetween(today, new Date(a))) - Math.abs(daysBetween(today, new Date(b))),
    );

  return nearest ?? null;
}

/** "Monday" is the next one, or today. */
function readWeekday(text: string, today: Date): string | null {
  const weekday = findWeekday(text);

  return weekday === null
    ? null
    : toIsoDay(addDays(today, (weekday - today.getUTCDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK));
}

/** The page shows each one before anybody is added, so whoever pasted the list sees which day it was read as. */
export function readFirstDay(
  text: string | null,
  { order, today }: { order: DateOrder; today: Date },
): string | null {
  return text
    ? (readDate(text, order) ??
        readPrintedDay(text, order) ??
        readWithoutYear(text, today) ??
        (/\d/u.test(text) ? null : readWeekday(text, today)))
    : null;
}
