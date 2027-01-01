import { normalizeString } from "@zoonk/utils/string";
import { type GradeName } from "../places/read-grades";
import { guessColumns } from "./guess-columns";
import { readClassName } from "./read-class-name";
import { type ListColumn, readHeading } from "./read-heading";
import { type ListSheet } from "./read-list";

export type TableColumn = { heading: string; index: number; meaning: ListColumn | null };

export type TableRow = {
  cells: string[];
  /** What the lines above it, or the sheet's own name, say its class is. */
  classText: string;
  /** Where it is in the file, the same each time the file is read. */
  id: string;
  row: number;
  sheet: string | null;
};

export type ListTable = {
  columns: TableColumn[];
  isStaff: boolean;
  /** The lines that say what the rows mean: the headings, and the class above them. */
  lines: string[];
  rows: TableRow[];
};

const FEWEST_KNOWN = 2;
const KNOWN_SHARE = 0.4;

/** "Suma" isn't here: it's also how Sumaya and Suman begin, and a list may never lose somebody. */
const TOTAL = /^(?:sub)?total|^totais|^gesamt|^toplam|^razem|^合計|^計$|^합계|^총/u;

/** What a gradebook says under each piece of work, or of the whole class at the end. */
const ABOUT_WORK =
  /^(?:(?:due )?date|(?:max )?points(?: possible)?|(?:class )?average|data|pontos|fecha|puntos|datum|punkte|punti|punkty|tarih|puan|media|promedio|moyenne|durchschnitt|srednia|ortalama|日付|点数|ポイント|平均|날짜|점수|평균)$/u;

/** Headings that are also somebody's name: "Anne" is a mother in Turkish and "Nina" a girl with no "ñ". */
const ALSO_NAMES = new Set([
  "adi",
  "anne",
  "child",
  "kind",
  "mae",
  "nina",
  "nino",
  "paterno",
  "reg",
  "rua",
]);

const NUMBER = /^[\d\s.,:/%-]*\d[\d\s.,:/%-]*$/u;
/** "3. Ana" and "3 Ana". */
const IN_ORDER = /^(?<place>\d{1,3})[\s.):-]+\p{L}{2}/u;

const CLASS_LABEL =
  /(?:^|\s)(?:turma|class|classe|klasse|clase|grupo|group|form|reg(?:istration)? group|klasa|sinif|クラス|학급)\s*:?\s*(?<name>.+)$/iu;

/** Another label on the same line: "Grupo: 2° B   Turno: Vespertino". */
const NEXT_LABEL = /\s+\p{L}+\.?\s?:.*$/u;

function listTexts(row: readonly string[]): string[] {
  return [...new Set(row.filter(Boolean))];
}

function countKnown(row: readonly string[]): number {
  const known = listTexts(row).flatMap((cell) => {
    const meaning = readHeading(cell);
    return meaning ? [`${meaning.of} ${meaning.what} ${meaning.nth}`] : [];
  });

  return new Set(known).size;
}

/** A heading, and never somebody: "Anne" and "Kind" side by side are a person. */
function isOnlyHeading(text: string): boolean {
  return readHeading(text) !== null && !ALSO_NAMES.has(text.trim().toLowerCase());
}

function isHeadingRow(row: readonly string[]): boolean {
  const known = countKnown(row);

  return (
    known >= FEWEST_KNOWN &&
    known >= listTexts(row).length * KNOWN_SHARE &&
    row.some((text) => isOnlyHeading(text))
  );
}

/** "Students" or "Name", which a list may have with no other heading we know. */
function namesWhoeverIsListed(text: string): boolean {
  const { of = "", what = "" } = readHeading(text) ?? {};

  return (
    isOnlyHeading(text) &&
    !/^\d/u.test(text) &&
    ["person", "teacher"].includes(of) &&
    ["name", "nameFamilyFirst", "givenName"].includes(what)
  );
}

/** "Students" or "Name" alone on top of one column of names. */
function isLoneHeading(row: readonly string[], next: readonly string[]): boolean {
  const [only = "", ...others] = listTexts(row);
  return others.length === 0 && namesWhoeverIsListed(only) && listTexts(next).length === 1;
}

/**
 * A gradebook's first line: who is listed, and then a column for each piece of work, which are most of them. Under
 * those words are an email and numbers, where under somebody's name there's another name.
 */
function isGradebookTop(row: readonly string[], next: readonly string[]): boolean {
  const [first = "", second = ""] = listTexts(row);

  return (
    (namesWhoeverIsListed(first) || countKnown([first, second]) === FEWEST_KNOWN) &&
    row.some((text, index) => {
      const under = next[index] ?? "";

      return (
        /\p{L}/u.test(text) && !text.includes("@") && (under.includes("@") || NUMBER.test(under))
      );
    })
  );
}

/** A merged cell repeats its text; the same file saved as values leaves the places after it empty. */
function fillGroups(top: readonly string[], under: readonly string[]): string[] {
  const filled: string[] = [];

  for (const [index, cell] of under.entries()) {
    filled.push(top[index] || (cell ? (filled.at(-1) ?? "") : ""));
  }

  return filled;
}

/** "Mother" over "Name" and "Phone" says whose they are. */
function joinHeadings(top: readonly string[], under: readonly string[]): string[] {
  const length = Math.max(top.length, under.length);
  const lower = Array.from({ length }, (_, index) => under[index] ?? "");

  return fillGroups(top, lower).map((group, index) => {
    const own = lower[index] ?? "";

    if (!own || !group || own === group) {
      return own || group;
    }

    const joined = `${group} ${own}`;
    return readHeading(joined) || readHeading(group) ? joined : own;
  });
}

function isGroupRow(row: readonly string[], next: readonly string[]): boolean {
  if (listTexts(row).length < FEWEST_KNOWN || !isHeadingRow(next)) {
    return false;
  }

  const hasGroup = row.some(
    (cell, index) => index > 0 && (cell === "" || cell === row[index - 1]) && next[index],
  );

  return hasGroup && row.some((cell) => readHeading(cell));
}

/** The class a line above a list names, when it does. */
function readClassLine({
  grades,
  isNamed = false,
  row,
}: {
  grades: GradeName[];
  /** True for a sheet's own name, which is short and never a person's. */
  isNamed?: boolean;
  row: readonly string[];
}): string | null {
  const texts = listTexts(row);
  const line = texts.join(" ");
  const labeled = CLASS_LABEL.exec(line)?.groups?.name?.replace(NEXT_LABEL, "").trim();

  const shift = /(?:turno|shift|jornada|per[ií]odo)\s*:?\s*(?<shift>\p{L}+)/iu.exec(line)?.groups
    ?.shift;

  // "3 Ana" is the third name of a list. "3 Oak" is a class only where something says so.
  const isClass = (text: string | undefined) => {
    const read = text ? readClassName({ gradeText: "", grades, text }) : null;
    const isShort = isNamed || text === labeled || /^\S+(?: \S{1,2})?$/u.test(read?.key ?? "");
    return isShort && (read?.gradeKeys.length ?? 0) > 0;
  };

  const found = [labeled, ...texts].find((text) => isClass(text)) ?? labeled;
  return found ? [found, shift].filter(Boolean).join(" - ") : null;
}

function readPlaceInOrder(row: readonly string[] = []): number {
  const [first = ""] = listTexts(row);
  return Number(IN_ORDER.exec(first)?.groups?.place);
}

/** "3 Al" under "2 Ana" or over "4 Ben" is the third of a list. Alone, it's class 3 AL. */
function isNumbered({ index, rows }: { index: number; rows: ListSheet["rows"] }): boolean {
  const place = readPlaceInOrder(rows[index]);

  return (
    readPlaceInOrder(rows[index - 1]) === place - 1 ||
    readPlaceInOrder(rows[index + 1]) === place + 1
  );
}

/** "Staff list" on top, and not "Teacher: Grace Lin" over her class. */
function saysStaff([first = "", second = ""]: string[]): boolean {
  return (
    !first.includes(":") &&
    !/\p{L}/u.test(second) &&
    first.split(/[^\p{L}\p{M}]+/u).some((word) => readHeading(word)?.of === "teacher")
  );
}

function toColumns(headings: readonly string[]): TableColumn[] {
  return headings.map((heading, index) => ({ heading, index, meaning: readHeading(heading) }));
}

/** How many things the line says of a person. */
function countFilled({ columns }: ListTable, row: readonly string[]): number {
  return columns.filter(({ index, meaning }) => meaning && row[index]).length;
}

/** A list split by pages or by class has the same columns again and again: it's one table. */
function joinTables(tables: ListTable[]): ListTable[] {
  const byColumns = Map.groupBy(tables, ({ columns, isStaff }) =>
    JSON.stringify([isStaff, columns.map(({ heading }) => normalizeString(heading))]),
  );

  return [...byColumns.values()].flatMap((same) => {
    const [first] = same;

    return first
      ? [
          {
            ...first,
            lines: same.flatMap(({ lines }) => lines),
            rows: same.flatMap(({ rows }) => rows),
          },
        ]
      : [];
  });
}

type SheetState = {
  classText: string;
  isStaff: boolean;
  lines: string[];
  /** Lines before any heading, or the whole of a list that has none. */
  loose: TableRow[];
  skipTo: number;
  tables: ListTable[];
};

function readHeadings({
  isFirst,
  next,
  row,
}: {
  isFirst: boolean;
  next: readonly string[] | undefined;
  row: readonly string[];
}): { columns: TableColumn[]; lines: number } | null {
  if (next && isGroupRow(row, next)) {
    return { columns: toColumns(joinHeadings(row, next)), lines: 2 };
  }

  const isTop = isFirst && next && (isLoneHeading(row, next) || isGradebookTop(row, next));
  const isHeading = isHeadingRow(row) || isTop;
  return isHeading ? { columns: toColumns(row), lines: 1 } : null;
}

function readLine({
  grades,
  index,
  place,
  sheet,
  state,
}: {
  grades: GradeName[];
  index: number;
  place: number;
  sheet: ListSheet;
  state: SheetState;
}): void {
  const { loose, tables } = state;
  const row = sheet.rows[index] ?? [];
  const texts = listTexts(row);
  const [first = ""] = texts;
  const table = tables.at(-1);

  const headings = readHeadings({ isFirst: !table, next: sheet.rows[index + 1], row });

  const id = `${place}.${index + 1}`;

  if (headings) {
    const lines = Array.from({ length: headings.lines }, (_, at) => `${place}.${index + at + 1}`);
    tables.push({ columns: headings.columns, isStaff: state.isStaff, lines, rows: [] });
    state.skipTo = index + headings.lines;
    return;
  }

  if (
    table &&
    texts.length > 1 &&
    ABOUT_WORK.test(normalizeString(first)) &&
    countFilled(table, row) === 1
  ) {
    return;
  }

  const isLine = texts.length === 1 || (texts.length === 2 && CLASS_LABEL.test(texts.join(" ")));

  const classText =
    isLine && !isNumbered({ index, rows: sheet.rows }) ? readClassLine({ grades, row }) : null;

  if (!table && saysStaff(texts)) {
    state.isStaff = true;
    state.lines.push(id);
  }

  if (classText !== null) {
    state.classText = classText;
    state.lines.push(id);
    return;
  }

  (table?.rows ?? loose).push({
    cells: row,
    classText: state.classText,
    id,
    row: index + 1,
    sheet: sheet.name,
  });
}

function readSheet({
  grades,
  place,
  sheet,
}: {
  grades: GradeName[];
  place: number;
  sheet: ListSheet;
}): ListTable[] {
  const name = sheet.name ?? "";

  const state: SheetState = {
    classText: readClassLine({ grades, isNamed: true, row: [name] }) ?? "",
    isStaff: saysStaff([name]),
    lines: [],
    loose: [],
    skipTo: 0,
    tables: [],
  };

  for (const [index, row] of sheet.rows.entries()) {
    const [first] = listTexts(row);

    if (index >= state.skipTo && first && !TOTAL.test(normalizeString(first))) {
      readLine({ grades, index, place, sheet, state });
    }
  }

  const { isStaff, lines, loose, tables } = state;

  // Lines above the headings are the school's name and the date it was printed.
  return tables.length > 0 || loose.length === 0
    ? tables.map((table) => ({ ...table, lines: [...table.lines, ...lines] }))
    : [{ columns: guessColumns({ grades, rows: loose }), isStaff, lines, rows: loose }];
}

export function findTables({
  grades,
  sheets,
}: {
  grades: GradeName[];
  sheets: ListSheet[];
}): ListTable[] {
  return joinTables(sheets.flatMap((sheet, place) => readSheet({ grades, place, sheet }))).filter(
    ({ rows }) => rows.length > 0,
  );
}
