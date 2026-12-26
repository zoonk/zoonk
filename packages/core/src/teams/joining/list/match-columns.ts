import { alignRows } from "./align-rows";
import { type Column, normalizeHeader, readHeader } from "./column-words";
import { type CutRows, type Rows, columnOf, cutHeader, shareOf } from "./cut-header";
import { isDay } from "./first-day";

export type MatchedColumns = {
  columns: Partial<Record<Column, number>>;
  people: Rows;
  /** Where a phone number is, which only tells two people of one name apart. */
  phoneAt?: number;
  /** The names of the columns that say nothing we know. */
  unused: string[];
  /** Columns with no name over them that say nothing we know. */
  unread: number[];
};

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u;
/** With a slip in it, such as no dot, it was still meant as one. */
const MEANT_AS_EMAIL = /^[^\s@<>]*@[^\s@<>]*$/u;
const MEANT_INSIDE = /[^\s<>"(),;]*@[^\s<>"(),;]*/u;
const EMAIL_INSIDE = /[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/u;
const NUMBER_AT_WORK = /^[A-Z]{0,4}[-\s]?\d{2,10}$/iu;
const LETTERS = /\p{L}/u;

function readRow(row: readonly string[]): [Column, number][] {
  return row.flatMap((cell, index): [Column, number][] => {
    const column = readHeader(cell);
    return column ? [[column, index]] : [];
  });
}

const MOST = 0.6;

/** Digits tell a code from a name, except in an address beside it: "Nina Park, nina2@finch.example". */
function isWhoSomebodyIs(cell: string): boolean {
  const { email, name } = splitAddress(cell);
  return (email !== null || LETTERS.test(name)) && !/\d/u.test(name);
}

/** What a team is called, and not a note about somebody. */
const MOST_WORDS = 4;

function isTeamName(cell: string): boolean {
  return (
    LETTERS.test(cell) &&
    !cell.includes("@") &&
    !isDay(cell) &&
    cell.split(/\s+/u).length <= MOST_WORDS
  );
}

function readContent(cells: readonly string[], teams: ReadonlySet<string>): Column | null {
  const distinct = new Set(cells.filter((cell) => cell.trim() !== "")).size;

  if (shareOf(cells, (cell) => MEANT_AS_EMAIL.test(cell)) >= MOST) {
    return "email";
  }

  if (shareOf(cells, isDay) >= MOST) {
    return "firstDay";
  }

  if (
    distinct > cells.length * MOST &&
    shareOf(cells, (cell) => NUMBER_AT_WORK.test(cell)) >= MOST
  ) {
    return "number";
  }

  if (shareOf(cells, (cell) => teams.has(normalizeHeader(cell))) >= MOST) {
    return "team";
  }

  if (shareOf(cells, isWhoSomebodyIs) >= MOST) {
    return distinct > cells.length * MOST || cells.length <= 2 ? "name" : "team";
  }

  return shareOf(cells, isTeamName) >= MOST ? "team" : null;
}

function toColumns(found: readonly [Column, number][]): Partial<Record<Column, number>> {
  // The first one wins: a list with two emails has the work one first more often than not.
  return Object.fromEntries(found.toReversed());
}

function nameColumns(found: readonly [Column, number][]): Partial<Record<Column, number>> {
  const byIndex = new Map(found.toReversed().map(([column, index]) => [index, column]));

  return toColumns(found.filter(([column, index]) => byIndex.get(index) === column));
}

function hasSomebody(columns: Partial<Record<Column, number>>): boolean {
  return [columns.name, columns.givenName, columns.familyName, columns.email].some(
    (index) => index !== undefined,
  );
}

function addByContent(
  columns: Partial<Record<Column, number>>,
  { people, teams }: { people: Rows; teams: ReadonlySet<string> },
) {
  const width = Math.max(0, ...people.map((row) => row.length));
  const used = new Set(Object.values(columns));

  // A list of one column holds names, addresses or both in a line, and a name is read out of any of them.
  if (width === 1 && used.size === 0) {
    return shareOf(columnOf(people, 0), isWhoSomebodyIs) >= MOST ? { name: 0 } : {};
  }

  const found = Array.from({ length: width }, (_, index) => index)
    .filter((index) => !used.has(index))
    .flatMap((index): [Column, number][] => {
      const column = readContent(columnOf(people, index), teams);
      return column ? [[column, index]] : [];
    });

  const nameAt = found.find(([column]) => column === "name")?.[1];

  // Beside a column of names, a second one of short words is where each of them works.
  const read = found.map(([column, index]): [Column, number] =>
    column === "name" && index !== nameAt ? ["team", index] : [column, index],
  );

  return { ...toColumns(read.filter(([column]) => columns[column] === undefined)), ...columns };
}

const LIST_VALUE = /^\S*@\S*$|^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/u;

export function cutPeopleHeader(rows: Rows): CutRows {
  const { above, people } = cutHeader(rows, { isValue: (cell) => LIST_VALUE.test(cell.trim()) });

  return {
    above,
    people:
      above.length > 0
        ? people
        : alignRows(people, { isAnchor: (cell) => MEANT_AS_EMAIL.test(cell), joinsNames: true }),
  };
}

/**
 * By the names over them, in our ten languages and in as many rows of headers as there are, then by what's in
 * the ones nobody named, the company's own teams included. Null when no column has names or emails.
 */
export function matchColumns(
  { above, people }: CutRows,
  { teams = [] }: { teams?: readonly string[] } = {},
): MatchedColumns | null {
  const named = nameColumns(above.toReversed().flatMap((row) => readRow(row)));
  const isBare = above.length === 0;

  const guessed = addByContent(named, {
    people,
    teams: new Set(teams.map((team) => normalizeHeader(team))),
  });

  // With names over the columns, only who somebody is may be guessed: "Salary" is nobody's team.
  const columns = isBare
    ? guessed
    : {
        ...(!hasSomebody(named) && guessed.name !== undefined && { name: guessed.name }),
        ...(guessed.email !== undefined && { email: guessed.email }),
        ...named,
      };

  const used = new Set(Object.values(columns));
  const width = Math.max(0, ...people.map((row) => row.length));

  const unread = isBare
    ? Array.from({ length: width }, (_, index) => index).filter((index) => !used.has(index))
    : [];

  // Named as it stands right over the column, and only where somebody wrote something under it.
  const unused = Array.from({ length: width }, (_, index) => index).flatMap((index) => {
    const label = above.findLast((row) => (row[index] ?? "").trim() !== "")?.[index]?.trim();
    const isFilled = columnOf(people, index).some((cell) => cell.trim() !== "");
    return label && isFilled && !used.has(index) ? [label] : [];
  });

  return hasSomebody(columns) && people.length > 0
    ? { columns, people, phoneAt: findPhoneColumn(above), unread, unused }
    : null;
}

const PHONE_WORDS: ReadonlySet<string> = new Set(
  [
    "phone",
    "telephone",
    "tel",
    "mobile",
    "cell",
    "cellphone",
    "whatsapp",
    "telefon",
    "telefonnummer",
    "handy",
    "handynummer",
    "mobil",
    "mobilnummer",
    "mobiltelefon",
    "teléfono",
    "móvil",
    "celular",
    "téléphone",
    "portable",
    "telefono",
    "cellulare",
    "telefone",
    "fone",
    "電話",
    "電話番号",
    "携帯",
    "携帯電話",
    "携帯番号",
    "전화",
    "전화번호",
    "휴대폰",
    "휴대전화",
    "komórka",
    "telefonu",
    "cep",
  ].map((word) => normalizeHeader(word)),
);

function findPhoneColumn(above: Rows): number | undefined {
  const at = above.flatMap((row) =>
    row.flatMap((cell, index) =>
      normalizeHeader(cell)
        .split(" ")
        .some((word) => PHONE_WORDS.has(word))
        ? [index]
        : [],
    ),
  );

  return at[0];
}

const PHONE = /[+(]?\d[\d\s().-]{5,}\d/u;
const LEAST_DIGITS = 7;

function findPhone(text: string): string | null {
  const [phone = ""] = PHONE.exec(text) ?? [];
  return phone.replaceAll(/\D/gu, "").length >= LEAST_DIGITS && !isDay(phone) ? phone : null;
}

/** Its digits alone, however it's written. */
export function readPhone(text: string): string | null {
  return findPhone(text)?.replaceAll(/\D/gu, "") ?? null;
}

/** "Marco 718 555 0188" is Marco. */
function dropPhone(text: string): string {
  const phone = findPhone(text);
  return phone ? text.replace(phone, " ").replaceAll(/\s+/gu, " ").trim() : text;
}

/** `mistyped` was meant as an address and isn't one, such as "paul@finch". */
export function splitAddress(text: string): {
  email: string | null;
  mistyped: string | null;
  name: string;
} {
  const [email = null] = EMAIL_INSIDE.exec(text) ?? [];
  const [mistyped = null] = (email === null && MEANT_INSIDE.exec(text)) || [];
  const address = email ?? mistyped;

  return {
    email,
    mistyped,
    name: address
      ? dropPhone(text.replace(address, " "))
          .replaceAll(/[<>"(),;]+/gu, " ")
          .trim()
      : dropPhone(text.trim()),
  };
}

export function isEmail(text: string): boolean {
  return EMAIL.test(text);
}
