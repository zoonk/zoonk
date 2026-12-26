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
const TOTAL = /^(?:sub)?total|^totais|^suma|^gesamt|^toplam|^razem|^totale|^合計|^計$|^합계|^총/u;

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

function isHeadingRow(row: readonly string[]): boolean {
  const known = countKnown(row);
  return known >= FEWEST_KNOWN && known >= listTexts(row).length * KNOWN_SHARE;
}

/** "Students" or "Name" alone on top of one column of names. */
function isLoneHeading(row: readonly string[], next: readonly string[] | undefined): boolean {
  const [only, ...others] = listTexts(row);

  return Boolean(
    only &&
    others.length === 0 &&
    ["name", "nameFamilyFirst", "givenName"].includes(readHeading(only)?.what ?? "") &&
    next &&
    listTexts(next).length === 1,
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

/** "Staff list" on top, and not "Teacher: Grace Lin" over her class. */
function saysStaff(text: string): boolean {
  return (
    !text.includes(":") &&
    text.split(/[^\p{L}\p{M}]+/u).some((word) => readHeading(word)?.of === "teacher")
  );
}

function toColumns(headings: readonly string[]): TableColumn[] {
  return headings.map((heading, index) => ({ heading, index, meaning: readHeading(heading) }));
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

  const isHeading = isHeadingRow(row) || (isFirst && isLoneHeading(row, next));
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

  const isLine = texts.length === 1 || (texts.length === 2 && CLASS_LABEL.test(texts.join(" ")));
  const classText = isLine ? readClassLine({ grades, row }) : null;

  if (!table && saysStaff(first)) {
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
    isStaff: saysStaff(name),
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
