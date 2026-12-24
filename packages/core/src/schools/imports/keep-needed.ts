import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type TableColumn, findTables } from "./find-tables";
import { type HeadingMeaning } from "./heading-words";
import { type ListAnswers } from "./list-contract";
import { type ListSheet } from "./read-list";
import { readPersonName } from "./read-person-name";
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
  table,
}: {
  cell: string;
  column: TableColumn | undefined;
  firstNames: ReadonlySet<string>;
  keepsRecords: boolean;
  language: string;
  table: SettledTable;
}): string {
  const what = column?.meaning?.what;

  if (!column?.meaning || !what) {
    return "";
  }

  if (keepsRecords || table.isStaff || PRACTICE.has(what)) {
    return cell;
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

/**
 * The list with only what the school may keep and we use, each thing where it was, so it reads the same.
 * Everything else is gone before the first save: a religion, a blood type, and in a practice space every
 * family name, birth date, phone and parent.
 */
export function keepNeeded({
  chosen,
  keepsRecords,
  place,
  sheets,
}: {
  chosen: ChosenColumns;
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
                table,
              }),
            )
          : row.map((cell) => (lines.has(id) ? cell : ""));
      }),
    })),
  };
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
