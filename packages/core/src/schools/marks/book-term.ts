import "server-only";
import { type TermResult } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { type YearRules } from "../places/year-schema";
import { findCellScale, findScale, haveOneScale, readContribution } from "./book-cell";
import { type BookRows, type ColumnRow, type Place } from "./book-rows";
import { readBroughtMark } from "./brought-marks";
import { type Cell, addUpCells } from "./cell";
import { type Contribution, closedTermSchema } from "./closed-term";
import { getKind } from "./mark-columns";

export type TermPlace = { subjectKey: string; termKey: string };

export type BookTerm = {
  closedAt: Date | null;
  comment: string | null;
  draft: string | null;
  /** Whose place answers for it: where its row is, or will be. Empty for someone with no place. */
  enrollmentId: string;
  familySeesAt: Date | null;
  /** The grade it's earned in, whose scale its marks are on. */
  gradeKey: string;
  /** This class answers for it. Someone who moved in the term is their new class's to close. */
  isOurs: boolean;
  missing: number;
  /** How it was made, in the order of the columns. */
  parts: Contribution[];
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

/**
 * What a student has in each column of a subject, in every class they were in, once for each column. Marks on
 * another scale stay in the grade they were given in, since the two can't be added up.
 */
function listContributions({
  here,
  isRecovery,
  personId,
  rows,
  subjectKey,
  termKey,
}: {
  /** The place it's for, whose scale it's on. */
  here: Place | undefined;
  isRecovery: boolean;
  personId: string;
  rows: BookRows;
  subjectKey: string;
  termKey?: string;
}): Contribution[] {
  const { columns, placesOf, rules, subjectKeyOf } = rows;

  const places = here ? (placesOf.get(personId) ?? []) : [];

  const readsAlike = (column: ColumnRow) => (one: Place) => {
    const kind = getKind(column);

    return (
      here !== undefined &&
      haveOneScale(rules, [one, here], kind) &&
      // A skill of the grade they left isn't one of the grade they're in.
      (kind !== "skill" || findCellScale(rules, here, { ...column, kind }) !== null)
    );
  };

  return [...Map.groupBy(places, ({ classId }) => classId)].flatMap(([classId, stays]) =>
    columns
      .filter(
        (column) =>
          column.classId === classId &&
          column.isRecovery === isRecovery &&
          subjectKeyOf.get(column.classSubjectId) === subjectKey &&
          (termKey === undefined || column.termKey === termKey),
      )
      .flatMap(
        (column) =>
          readContribution({ column, rows, stays: stays.filter(readsAlike(column)) }) ?? [],
      ),
  );
}

/** A term this student wasn't at the school for, before they came or after they left. */
function wasElsewhere(places: readonly Place[], term: YearRules["terms"][number]): boolean {
  const [first] = places;
  const last = places.at(-1);

  return (
    (first !== undefined && parseIsoDay(term.ends) < first.startsOn) ||
    (places.every(({ endsOn }) => endsOn) &&
      Boolean(last?.endsOn && parseIsoDay(term.starts) > last.endsOn))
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

  const findRow = (place: Place | undefined) => {
    const subject = place?.schoolClass.subjects.find((one) => one.subjectKey === subjectKey);
    return resultOf.get(`${place?.id}:${subject?.id}:${termKey}`);
  };

  // Whoever closed it answers for it, wherever the student went after. Until then, of the classes they were
  // in, it's the last one of the term.
  const here =
    places.findLast((place) => findRow(place)?.closedAt) ??
    places.findLast(({ startsOn }) => term && startsOn <= parseIsoDay(term.ends)) ??
    places[0];

  const row = findRow(here);

  const saved = {
    ...toSaved(row),
    enrollmentId: here?.id ?? "",
    gradeKey: here?.gradeKey ?? "",
    isOurs: here?.classId === classId,
  };

  if (row?.closedAt) {
    return { ...saved, ...closedTermSchema.parse(row.calculated), missing: 0, where: "here" };
  }

  if (term && wasElsewhere(places, term)) {
    return { ...saved, ...readBrought({ here, places, rows, subjectKey, termKey }) };
  }

  const scale = here ? findScale(rules, here) : null;
  const asked = { here, isRecovery: false, personId, rows, subjectKey, termKey };
  const parts = listContributions(asked).filter(({ cell }) => cell.state !== "notOwed");
  const result = addUpCells({ cells: parts, scale });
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
  const here = rows.placesOf.get(personId)?.at(-1);

  return (
    listContributions({ here, isRecovery: true, personId, rows, subjectKey })
      .map(({ cell }) => cell)
      .find(({ state }) => state === "given" || state === "excused") ?? null
  );
}
