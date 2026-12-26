import { toIsoDay } from "@zoonk/utils/calendar-day";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { type Column, normalizeHeader } from "./column-words";
import { type MatchedColumns, isEmail, splitAddress } from "./match-columns";

export type ListedPerson = {
  email: string | null;
  firstDay: string | null;
  language: SupportedLocale | null;
  lead: string | null;
  /** What stood for an email and isn't one. */
  mistyped: string | null;
  name: string;
  number: string | null;
  place: string | null;
  row: number;
  /** Of a workbook with people on more than one. */
  sheet: string | null;
  team: string | null;
  /**
   * What stood beside them that we couldn't place, from a line or two somebody typed. Empty for a longer list: a column
   * nobody asked for, such as pay, is never kept.
   */
  unread: string | null;
};

const MAX_FIELD = 80;

const TOTALS =
  /^(?:(?:sub|grand )?totals?|(?:sub)?total (?:geral|general|général)|summe|gesamt|totale|razem|toplam|合計|합계)\s*:?\s*\d*$/iu;

const TYPED_LINES = 2;
const LAST_DAY = 31;
const COUNTRIES_MONTH_FIRST: ReadonlySet<string> = new Set(["US", "PH", "PR"]);
const MONTHS = 12;

function clean(text: string | undefined): string | null {
  const value = (text ?? "").normalize("NFC").replaceAll(/\s+/gu, " ").trim().slice(0, MAX_FIELD);
  return value === "" || /^[-–—.]+$/u.test(value) ? null : value;
}

const LANGUAGES: ReadonlyMap<string, SupportedLocale> = new Map(
  SUPPORTED_LOCALES.flatMap((locale) => [
    [locale, locale] as const,
    ...SUPPORTED_LOCALES.map((spoken) => {
      const name = new Intl.DisplayNames(spoken, { type: "language" }).of(locale) ?? locale;
      return [normalizeHeader(name), locale] as const;
    }),
  ]),
);

function readLanguage(text: string | null): SupportedLocale | null {
  if (!text) {
    return null;
  }

  const code = text.toLowerCase().split(/[-_]/u)[0] ?? "";
  return LANGUAGES.get(normalizeHeader(text)) ?? LANGUAGES.get(code) ?? null;
}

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

/** "PARK" and "nina park" are written as names are; "McKay" and "de la Cruz" stay as they came. */
function toNameCase(name: string): string {
  const isOneCase = name === name.toUpperCase() || name === name.toLowerCase();

  return isOneCase
    ? name.toLowerCase().replaceAll(/(?<=^|[\s\-'’])\p{L}/gu, (letter) => letter.toUpperCase())
    : name;
}

const HAS_DOT = /\p{L}\.\p{L}/u;

/** "none" in a column of emails is nobody's, and "paul.finch.example" is one with a slip. */
function readMistyped(cell: string | null): string | null {
  return cell && !isEmail(cell) && (cell.includes("@") || HAS_DOT.test(cell)) ? cell : null;
}

const TURNED = /^(?<family>[^,]+),\s*(?<given>[^,]+)$/u;

/** A list that writes "Park, Nina" does it on nearly every line. */
function isFamilyFirst(names: readonly (string | null)[]): boolean {
  const filled = names.filter((name) => name !== null);
  return filled.filter((name) => TURNED.test(name)).length > filled.length / 2;
}

/** One line alone is turned when it can't be read another way: "Weiss, Alan", and never "Alan Weiss, DPT". */
function turnName(name: string, familyFirst: boolean): string {
  const { family = "", given = "" } = TURNED.exec(name)?.groups ?? {};
  return given && (familyFirst || !family.includes(" ")) ? `${given} ${family}` : name;
}

/** "Nome" is the whole name, or only the first one when "Sobrenome" is beside it. "Name" beside "Vorname" is the last. */
function joinNames({
  family,
  given,
  whole,
}: {
  family: string | null;
  given: string | null;
  whole: string | null;
}): string | null {
  if (!whole || (given && family)) {
    return [given, family].filter(Boolean).join(" ") || null;
  }

  const words = new Set(normalizeHeader(whole).split(" "));

  const isInside = normalizeHeader(given ?? family ?? "")
    .split(" ")
    .some((word) => word === "" || words.has(word));

  if (isInside) {
    return whole;
  }

  return given ? `${given} ${whole}` : `${whole} ${family}`;
}

function nameFromEmail(email: string): string {
  return toNameCase(
    (email.split("@")[0] ?? "")
      .replace(/\+.*$/u, "")
      .replaceAll(/[._\-\d]+/gu, " ")
      .trim(),
  );
}

export function readPeople(
  { columns, people, unread = [] }: Omit<MatchedColumns, "unread"> & { unread?: readonly number[] },
  { country }: { country: string },
): ListedPerson[] {
  const cell = (row: readonly string[], column: Column) => {
    const index = columns[column];
    return index === undefined ? null : clean(row[index]);
  };

  const order = findDateOrder(
    people.map((row) => cell(row, "firstDay")),
    country,
  );

  const readUnread = (row: readonly string[]): string | null => {
    const word = unread
      .map((column) => clean(row[column]))
      .find((text) => text !== null && /\p{L}/u.test(text));

    if (!word) {
      return null;
    }

    return people.length > TYPED_LINES ? "" : word;
  };

  const familyFirst = isFamilyFirst(people.map((row) => cell(row, "name")));

  return people.flatMap((row, index): ListedPerson[] => {
    const written = splitAddress(cell(row, "name") ?? "");
    const address = (cell(row, "email") ?? written.email ?? "").toLowerCase();
    const email = isEmail(address) ? address : null;

    const whole = joinNames({
      family: cell(row, "familyName"),
      given: cell(row, "givenName"),
      whole: turnName(written.name, familyFirst) || null,
    });

    const name = whole ?? (email ? nameFromEmail(email) : "");

    if (!/\p{L}/u.test(name) || row.some((text) => TOTALS.test(text.trim()))) {
      return [];
    }

    return [
      {
        email,
        firstDay: readDate(cell(row, "firstDay"), order),
        language: readLanguage(cell(row, "language")),
        lead: cell(row, "lead"),
        mistyped: email ? null : (readMistyped(cell(row, "email")) ?? written.mistyped),
        name: toNameCase(name),
        number: cell(row, "number"),
        place: cell(row, "place"),
        row: index,
        sheet: null,
        team: cell(row, "team"),
        unread: readUnread(row),
      },
    ];
  });
}
