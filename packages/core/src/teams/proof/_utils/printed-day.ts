import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type DateOrder, readDate } from "../../joining/list/read-date";

const MONTHS = 12;
const MONTH_LENGTHS = ["long", "short"] as const;
const LAST_DAY = 31;
const SHORTEST_MONTH = 3;
const ANY_YEAR = 2026;

function toPlain(text: string): string {
  return text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
}

function listMonthWords(): (readonly [word: string, month: number])[] {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    MONTH_LENGTHS.flatMap((length) =>
      Array.from({ length: MONTHS }, (_, index) => {
        const day = new Date(Date.UTC(ANY_YEAR, index, 1));
        const options = { month: length, timeZone: "UTC" } as const;
        const alone = new Intl.DateTimeFormat(locale, options).format(day);

        // Polish writes "wrzesień" alone and "września" in a date.
        const inDate = new Intl.DateTimeFormat(locale, { ...options, day: "numeric" })
          .formatToParts(day)
          .find(({ type }) => type === "month")?.value;

        return [alone, inDate ?? alone].map(
          (name) => [toPlain(name).replaceAll(/[^\p{L}]/gu, ""), index + 1] as const,
        );
      }).flat(),
    ),
  ).filter(([word]) => word.length >= SHORTEST_MONTH);
}

const ANY_MONTH: ReadonlySet<string> = new Set(listMonthWords().map(([word]) => word));

/** Less a word that means one month in one of our languages and another in the next. */
const MONTH_BY_WORD: ReadonlyMap<string, number> = new Map(
  [...Map.groupBy(listMonthWords(), ([word]) => word)].flatMap(([word, uses]) => {
    const months = new Set(uses.map(([, month]) => month));
    const [month] = months;
    return month && months.size === 1 ? [[word, month] as const] : [];
  }),
);

export function findMonth(text: string): number | null {
  const months = new Set(
    toPlain(text)
      .split(/[^\p{L}]+/u)
      .flatMap((word) => MONTH_BY_WORD.get(word) ?? []),
  );

  const [month] = months;
  return months.size === 1 ? (month ?? null) : null;
}

/** Also one that means another month in the next language: which one doesn't matter here. */
export function isMonthWord(word: string): boolean {
  return ANY_MONTH.has(toPlain(word));
}

export function hasMonth(text: string): boolean {
  return findMonth(text) !== null;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDay(year: number, month: number, day: number): string | null {
  return readDate(`${year}-${pad(month)}-${pad(day)}`, "dayFirst");
}

/** "14 de setembro de 2026", "Sept. 14th, 2026": one day, one month's name and one year, or nothing. */
function readWordedDay(text: string): string | null {
  const numbers = [...text.matchAll(/\d+/gu)].map(([number]) => number);
  const year = numbers.find((number) => number.length === "2026".length);
  const day = numbers.find((number) => number.length <= 2 && Number(number) <= LAST_DAY);
  const month = findMonth(text);

  return numbers.length === 2 && year && day && month
    ? toIsoDay(Number(year), month, Number(day))
    : null;
}

/** Three numbers, the year first in some countries and last in the rest: "14/09/2026", "2026年9月14日". */
function readNumberedDay(text: string, order: DateOrder): string | null {
  const numbers = [...text.matchAll(/\d+/gu)].map(([number]) => number);
  return numbers.length === 3 && !findMonth(text) ? readDate(numbers.join("/"), order) : null;
}

/**
 * Null for anything but one whole day: a month alone, a length of time, a word of a language we don't know.
 */
export function readPrintedDay(text: string | null, order: DateOrder): string | null {
  return text ? (readWordedDay(text) ?? readNumberedDay(text, order)) : null;
}
