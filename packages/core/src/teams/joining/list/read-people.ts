import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { type Column, normalizeHeader } from "./column-words";
import { readFirstDay } from "./first-day";
import { type MatchedColumns, isEmail, readPhone, splitAddress } from "./match-columns";
import { findDateOrder } from "./read-date";

export type ListedPerson = {
  email: string | null;
  firstDay: string | null;
  language: SupportedLocale | null;
  lead: string | null;
  /** Each beside the team it was written with: whoever leads one of somebody's teams doesn't lead the other. */
  leads: { lead: string; team: string }[];
  /** What stood for an email and isn't one. */
  mistyped: string | null;
  name: string;
  /** What stood for their first day and isn't one, such as February 31. */
  notDay: string | null;
  number: string | null;
  /** Its digits, which only tell two people of one name apart. It goes once the list is added. */
  phone: string | null;
  place: string | null;
  row: number;
  /** Of a workbook with people on more than one. */
  sheet: string | null;
  teams: string[];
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
  {
    columns,
    people,
    phoneAt,
    unread = [],
  }: Pick<MatchedColumns, "columns" | "people" | "phoneAt"> & { unread?: readonly number[] },
  { country, today }: { country: string; today: Date },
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

    const [lead, team] = [cell(row, "lead"), cell(row, "team")];
    const day = cell(row, "firstDay");
    const firstDay = readFirstDay(day, { order, today });

    const name = whole ?? (email ? nameFromEmail(email) : "");

    if (!/\p{L}/u.test(name) || row.some((text) => TOTALS.test(text.trim()))) {
      return [];
    }

    return [
      {
        email,
        firstDay,
        language: readLanguage(cell(row, "language")),
        lead,
        leads: lead && team ? [{ lead, team }] : [],
        mistyped: email ? null : (readMistyped(cell(row, "email")) ?? written.mistyped),
        name: toNameCase(name),
        notDay: firstDay ? null : day,
        number: cell(row, "number"),
        phone: readPhone((phoneAt === undefined ? null : row[phoneAt]) ?? cell(row, "name") ?? ""),
        place: cell(row, "place"),
        row: index,
        sheet: null,
        teams: team ? [team] : [],
        unread: readUnread(row),
      },
    ];
  });
}
