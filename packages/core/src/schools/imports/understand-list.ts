import { normalizeString } from "@zoonk/utils/string";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { makeClassBook } from "./class-book";
import { unclearLanguage } from "./duolingo";
import { type ListTable, findTables } from "./find-tables";
import { type ListAnswers } from "./list-contract";
import { getUsualDayOrder } from "./read-dates";
import { type ListColumn } from "./read-heading";
import { type ListSheet } from "./read-list";
import { readPeople } from "./read-people";
import { findFirstName } from "./read-person-name";
import { settleColumns } from "./settle-columns";
import { type ExistingPeople, type UnderstoodList, settlePeople } from "./settle-people";
import { whoseEmails } from "./whose-emails";

/** What someone, or the model, said a heading we don't know means. */
export type ChosenColumns = Record<string, ListColumn>;

/** A country we haven't prepared still says which language its lists are in. */
export function getListLanguage({ code, languages, prepared }: Place): string {
  const [first = "en"] = languages;
  return prepared ? first : new Intl.Locale(`und-${code.slice(0, 2)}`).maximize().language;
}

export function applyChosen(table: ListTable, chosen: ChosenColumns): ListTable {
  return {
    ...table,
    columns: table.columns.map((column) => ({
      ...column,
      meaning: column.meaning ?? chosen[column.heading] ?? null,
    })),
  };
}

export function readFirstNames(tables: ListTable[]): Set<string> {
  const names = tables.flatMap(({ columns, rows }) =>
    columns
      .filter(({ meaning }) => meaning && ["givenName", "name"].includes(meaning.what))
      .flatMap(({ index }) => rows.map(({ cells }) => findFirstName(cells[index] ?? ""))),
  );

  return new Set(names.filter((name) => name !== null));
}

/**
 * Who is in a school's list, and what only a person can tell. It decides the same way each time, so an
 * answer is the list read again with it, and nothing is saved here.
 */
export function understandList({
  answers: given,
  chosen = {},
  existing = { staff: [], students: [] },
  place,
  sheets,
  today,
}: {
  answers: ListAnswers;
  chosen?: ChosenColumns;
  /** People the school has already, by the ids they have there. */
  existing?: ExistingPeople;
  place: Place;
  sheets: ListSheet[];
  today: string;
}): UnderstoodList {
  const answers = { ...given, emails: whoseEmails({ answers: given, place }) };
  const grades = listGradeNames(place.stages);
  const language = getListLanguage(place);
  const tables = findTables({ grades, sheets }).map((table) => applyChosen(table, chosen));

  const ambiguous = tables.some((table) =>
    table.columns.some((column) => unclearLanguage(column.heading)),
  );

  const settled = tables.map((table) => {
    const columns = table.columns.map((column) =>
      unclearLanguage(column.heading) && answers.language !== "home"
        ? { ...column, meaning: null }
        : column,
    );

    return settleColumns({ grades, table: { ...table, columns } });
  });

  const context = {
    answers,
    firstNames: readFirstNames(tables),
    language,
    place: place.code,
    today,
    usualOrder: getUsualDayOrder({ country: place.code, language }),
  };

  const read = settled.map((table) => readPeople({ context, table }));

  const book = makeClassBook({
    answers,
    existing: existing.classes ?? [],
    place,
    said: read.flatMap((part) => part.rows.flatMap(({ classes }) => classes)),
    students: read.flatMap((part) =>
      part.rows.flatMap(({ classes, student, teacher }) =>
        student ? classes.map((one) => ({ ...one, rollNumber: student.rollNumber, teacher })) : [],
      ),
    ),
  });

  const rows = read
    .flatMap((part) => part.rows)
    .map((row) => {
      const said = row.student && row.classes.length === 0 ? book.rest : row.classes;
      const inClasses = said.flatMap((one) => book.add(one, { isStaff: !row.student }) ?? []);
      return { ...row, classKeys: [...new Set(inClasses.map(({ key }) => key))], inClasses };
    });

  return settlePeople({
    answers,
    existing,
    place,
    read: {
      classes: [...book.classes.values()],
      doubts: {
        language: ambiguous && !answers.language,
        pair: book.pairDoubt,
        rows: read.flatMap(({ doubts }) => doubts),
        sharedName: book.nameDoubt,
      },
      left: read.reduce((sum, part) => sum + part.left, 0),
      leftOut: [...new Set(settled.flatMap(({ leftOut }) => leftOut))],
      rows,
      unreadPhones: [...new Set(read.flatMap(({ unreadPhones }) => unreadPhones))],
    },
  });
}
