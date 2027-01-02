import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type DuolingoRow, isName } from "./duolingo";
import { type TableColumn, findTables } from "./find-tables";
import { type HeadingMeaning } from "./heading-words";
import { type ListAnswers } from "./list-contract";
import { readEmails } from "./read-contacts";
import { type ListSheet } from "./read-list";
import { findFirstName, readPersonName } from "./read-person-name";
import { saysTheyLeft } from "./role-words";
import { type SettledTable, settleColumns } from "./settle-columns";
import {
  type ChosenColumns,
  applyChosen,
  getListLanguage,
  readFirstNames,
} from "./understand-list";

const NAMES: ReadonlySet<HeadingMeaning> = new Set([
  "calledName",
  "familyName",
  "givenName",
  "name",
  "nameFamilyFirst",
]);

const PRACTICE: ReadonlySet<HeadingMeaning> = new Set([
  "class",
  "grade",
  "role",
  "rollNumber",
  "shift",
  "status",
  "subject",
]);

/** The first name, and an initial that tells two of them apart. */
function shorten({
  firstNames,
  isFamilyFirst,
  language,
  text,
}: {
  firstNames: ReadonlySet<string>;
  isFamilyFirst: boolean;
  language: string;
  text: string;
}): string {
  const name = readPersonName({ familyFirst: isFamilyFirst, firstNames, language, text });
  const [initial] = name?.familyName ?? "";

  if (!name) {
    return "";
  }

  const note = /\((?<note>[^()]*)\)/u.exec(text)?.groups?.note ?? "";
  const short = initial ? `${initial.toUpperCase()}., ${name.givenName}` : name.givenName;
  return saysTheyLeft(note) ? `${short} (${note})` : short;
}

function keepCell({
  cell,
  column,
  firstNames,
  keepsRecords,
  language,
  ownEmails,
  table,
}: {
  cell: string;
  column: TableColumn | undefined;
  firstNames: ReadonlySet<string>;
  keepsRecords: boolean;
  language: string;
  /** Null where no email is kept. `others` are in a column that isn't the student's, such as a parent's. */
  ownEmails: { others: ReadonlySet<string> } | null;
  table: SettledTable;
}): string {
  const what = column?.meaning?.what;

  if (!column?.meaning || !what) {
    return "";
  }

  if (keepsRecords || table.isStaff || PRACTICE.has(what)) {
    return cell;
  }

  // The email alone: a phone beside it in one cell is their family's.
  if (ownEmails && what === "email" && column.meaning.of === "person") {
    return readEmails(cell)
      .flatMap(({ address }) => (ownEmails.others.has(address) ? [] : [address]))
      .join(" ");
  }

  const isKept = column.meaning.of === "person" || column.meaning.of === "teacher";

  if (!isKept || !NAMES.has(what) || what === "calledName") {
    return "";
  }

  if (what === "givenName") {
    return cell;
  }

  return what === "familyName"
    ? (cell.trim()[0] ?? "")
    : shorten({ firstNames, isFamilyFirst: what === "nameFamilyFirst", language, text: cell });
}

/** Every email the list has outside the columns about the person of each line. */
function readOthersEmails(tables: readonly SettledTable[]): Set<string> {
  return new Set(
    tables.flatMap(({ columns, rows }) =>
      columns
        .filter(({ meaning }) => meaning?.of !== "person")
        .flatMap(({ index }) => rows.flatMap(({ cells }) => readEmails(cells[index] ?? "")))
        .map(({ address }) => address),
    ),
  );
}

/**
 * The list with only what the school may keep and we use, each thing where it was, so it reads the same.
 * Everything else is gone before the first save: a religion, a blood type, and in a practice space every
 * family name, birth date, phone and parent. A teacher alone whose students may log in keeps the students' emails too.
 */
export function keepNeeded({
  chosen,
  keepsEmails,
  keepsRecords,
  place,
  sheets,
}: {
  chosen: ChosenColumns;
  keepsEmails: boolean;
  keepsRecords: boolean;
  place: Place;
  sheets: ListSheet[];
}): { leftOut: string[]; sheets: ListSheet[] } {
  const grades = listGradeNames(place.stages);
  const language = getListLanguage(place);

  const tables = findTables({ grades, sheets }).map((table) =>
    settleColumns({ grades, table: applyChosen(table, chosen) }),
  );

  const firstNames = readFirstNames(tables);
  const ownEmails = keepsEmails ? { others: readOthersEmails(tables) } : null;

  const people = new Map(
    tables.flatMap((table) => table.rows.map(({ id }) => [id, table] as const)),
  );

  const lines = new Set(tables.flatMap((table) => table.lines));

  return {
    leftOut: [...new Set(tables.flatMap(({ leftOut }) => leftOut))],
    sheets: sheets.map(({ name, rows }, sheet) => ({
      name,
      rows: rows.map((row, index) => {
        const id = `${sheet}.${index + 1}`;
        const table = people.get(id);

        return table
          ? row.map((cell, at) =>
              keepCell({
                cell,
                column: table.columns[at],
                firstNames,
                keepsRecords,
                language,
                ownEmails,
                table,
              }),
            )
          : row.map((cell) => (lines.has(id) ? cell : ""));
      }),
    })),
  };
}

/** The same of Duolingo's reports, whose only word about anybody is a name. What isn't one keeps its first word, to ask about. */
export function keepLines({
  keepsRecords,
  lines,
  place,
}: {
  keepsRecords: boolean;
  lines: readonly DuolingoRow[];
  place: Place;
}): DuolingoRow[] {
  const language = getListLanguage(place);
  const firstNames = new Set(lines.flatMap(({ name }) => findFirstName(name) ?? []));

  return lines.map((line) => {
    const [first = ""] = line.name.split(/\s/u);

    const short = isName(line)
      ? shorten({ firstNames, isFamilyFirst: false, language, text: line.name })
      : first;

    return keepsRecords ? line : { ...line, name: short };
  });
}

/** Someone's own words on a doubt, held to what a practice space may keep. */
export function keepAnswers(answers: Partial<ListAnswers>, place: Place): Partial<ListAnswers> {
  const language = getListLanguage(place);

  const rows = Object.entries(answers.rows ?? {}).map(
    ([id, { gradeKey, name, skip }]): [string, ListAnswers["rows"][string]] => [
      id,
      {
        gradeKey,
        skip,
        ...(name && {
          name: shorten({ firstNames: new Set(), isFamilyFirst: false, language, text: name }),
        }),
      },
    ],
  );

  return { ...answers, ...(answers.rows && { rows: Object.fromEntries(rows) }) };
}
