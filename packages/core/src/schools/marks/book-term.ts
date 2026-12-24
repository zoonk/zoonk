import "server-only";
import { type TermResult } from "@zoonk/db";
import { z } from "zod";
import { toDate } from "../day/day-date";
import { type YearRules } from "../places/year-schema";
import { findScale, readCell } from "./book-cell";
import { type BookRows, type ColumnRow, type Place } from "./book-rows";
import { readBroughtMark } from "./brought-marks";
import { type Cell, NOT_OWED, addUpCells } from "./cell";
import { cellSchema } from "./cell-schema";
import { type BookColumn, toBookColumn } from "./mark-columns";

/**
 * A closed term as it was written down: the result, and each mark it was made from. Work that comes later, or
 * changes, is on the work's own page and moves nothing here until someone above works the term out again.
 */
export const closedTermSchema = z.object({
  /** By column. One they didn't owe isn't there. */
  cells: z.record(z.string(), cellSchema).default({}),
  value: z.number().nullable(),
});

export type TermPlace = { subjectKey: string; termKey: string };

export type BookTerm = {
  closedAt: Date | null;
  comment: string | null;
  draft: string | null;
  familySeesAt: Date | null;
  /** This class answers for it. Someone who moved in the term is their new class's to close. */
  isOurs: boolean;
  missing: number;
  /** How it was made, in the order of the columns. */
  parts: { cell: Cell; column: BookColumn }[];
  /** The row that holds its words, when there is one. */
  resultId: string | null;
  studentSeesAt: Date | null;
  /** A term of their last school is `elsewhere` until someone writes what they brought. */
  value: number | null;
  where: "brought" | "elsewhere" | "here";
};

function toSaved(row: TermResult | undefined) {
  return {
    closedAt: row?.closedAt ?? null,
    comment: row?.comment ?? null,
    draft: row?.commentDraft ?? null,
    familySeesAt: row?.familySeesAt ?? null,
    resultId: row?.id ?? null,
    studentSeesAt: row?.studentSeesAt ?? null,
  };
}

/** The columns of a subject that a place has: its own class's, and no other's. */
function listColumns({
  place,
  rows: { columns, subjectKeyOf },
  subjectKey,
}: {
  place: Place;
  rows: BookRows;
  subjectKey: string;
}): ColumnRow[] {
  return columns.filter(
    ({ classId, classSubjectId }) =>
      classId === place.classId && subjectKeyOf.get(classSubjectId) === subjectKey,
  );
}

/** A term this student wasn't at the school for, before they came or after they left. */
function wasElsewhere(places: readonly Place[], term: YearRules["terms"][number]): boolean {
  const [first] = places;
  const last = places.at(-1);

  return (
    (first !== undefined && toDate(term.ends) < first.startsOn) ||
    (places.every(({ endsOn }) => endsOn) &&
      Boolean(last?.endsOn && toDate(term.starts) > last.endsOn))
  );
}

function readBrought({
  here,
  places,
  rows,
  ...place
}: TermPlace & { here: Place | undefined; places: readonly Place[]; rows: BookRows }) {
  const brought = places
    .map((one) => readBroughtMark(one.brought, place))
    .find((mark) => mark !== null);

  const { value } = addUpCells({
    cells: [{ cell: { state: "given", value: brought ?? null }, weight: 1 }],
    scale: here ? findScale(rows.rules, here) : null,
  });

  return {
    missing: 0,
    parts: [],
    value,
    where: brought === undefined ? ("elsewhere" as const) : ("brought" as const),
  };
}

/** One student's term in a subject, whichever classes of the year they were in. */
export function readTerm({
  personId,
  rows,
  subjectKey,
  termKey,
}: TermPlace & { personId: string; rows: BookRows }): BookTerm {
  const { classId, placesOf, resultOf, rules } = rows;
  const places = placesOf.get(personId) ?? [];
  const term = rules.terms.find(({ key }) => key === termKey);

  // Of the classes they were in, the last one of the term answers for it.
  const here =
    places.findLast(({ startsOn }) => term && startsOn <= toDate(term.ends)) ?? places[0];

  const subject = here?.schoolClass.subjects.find((one) => one.subjectKey === subjectKey);
  const row = resultOf.get(`${here?.id}:${subject?.id}:${termKey}`);
  const saved = { ...toSaved(row), isOurs: here?.classId === classId };

  const listParts = (toCell: (column: ColumnRow, place: Place) => Cell) =>
    places.flatMap((place) =>
      listColumns({ place, rows, subjectKey })
        .filter((column) => !column.isRecovery && column.termKey === termKey)
        .map((column) => ({ cell: toCell(column, place), column: toBookColumn(column) }))
        .filter(({ cell }) => cell.state !== "notOwed"),
    );

  if (row?.closedAt) {
    const { cells, value } = closedTermSchema.parse(row.calculated);
    const parts = listParts(({ id }) => cells[id] ?? NOT_OWED);
    return { ...saved, missing: 0, parts, value, where: "here" };
  }

  if (term && wasElsewhere(places, term)) {
    return { ...saved, ...readBrought({ here, places, rows, subjectKey, termKey }) };
  }

  const parts = listParts((column, place) => readCell({ column, place, rows }));

  const result = addUpCells({
    cells: parts.map(({ cell, column }) => ({ cell, weight: column.weight })),
    scale: here ? findScale(rules, here) : null,
  });

  return { ...saved, ...result, parts, where: "here" };
}

/** The mark of a second exam after the year's own result. Null where nobody took one. */
export function readRecovery({
  personId,
  rows,
  subjectKey,
}: {
  personId: string;
  rows: BookRows;
  subjectKey: string;
}): Cell | null {
  return (
    (rows.placesOf.get(personId) ?? [])
      .flatMap((place) =>
        listColumns({ place, rows, subjectKey })
          .filter(({ isRecovery }) => isRecovery)
          .map((column) => readCell({ column, place, rows })),
      )
      .find(({ state }) => state === "given" || state === "excused") ?? null
  );
}
