import "server-only";
import { toDate } from "../day/day-date";
import { type Scale } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { isSameScale } from "../places/scale-values";
import { type YearRules } from "../places/year-schema";
import { type BookRows, type ColumnRow, type Place } from "./book-rows";
import { type Cell, toCell } from "./cell";
import { type Contribution } from "./closed-term";
import { getKind, isByHand, isHomework, toLine } from "./mark-columns";

export function findScale(
  { scales, stages }: Pick<YearRules, "scales" | "stages">,
  { gradeKey }: Pick<Place, "gradeKey">,
): Scale | null {
  return ruleFor({ grade: gradeKey, rules: scales, stages });
}

/** Whether two grades mark on the same scale, so what was earned in one can be added up in the other. */
export function haveOneScale(
  rules: Pick<YearRules, "scales" | "stages">,
  [one, other]: readonly [Pick<Place, "gradeKey">, Pick<Place, "gradeKey">],
): boolean {
  return isSameScale(findScale(rules, one), findScale(rules, other));
}

function wasIn(day: Date, { endsOn, startsOn }: Pick<Place, "endsOn" | "startsOn">): boolean {
  return startsOn <= day && (endsOn === null || day <= endsOn);
}

/** How much of what a student was given in the term they did, as a mark. */
function readHomeworkCell({
  column: { classSubjectId, termKey },
  rows: { homework, rules, toDayHere, work },
  stays,
  ...shared
}: Pick<Parameters<typeof toCell>[0], "mark" | "scale"> & {
  column: ColumnRow;
  rows: BookRows;
  stays: readonly Place[];
}): Cell {
  const term = rules.terms.find(({ key }) => key === termKey);

  const counts = stays.map((place) => {
    const given = homework.filter((one) => {
      const day = toDayHere(one.createdAt);

      return (
        one.classSubjectId === classSubjectId &&
        term !== undefined &&
        toDate(term.starts) <= day &&
        day <= toDate(term.ends) &&
        wasIn(day, place)
      );
    });

    return work.countHomework(place.id, given);
  });

  const outOf = counts.reduce((sum, { of }) => sum + of, 0);
  const points = counts.reduce((sum, { done }) => sum + done, 0);

  return toCell({
    ...shared,
    hasOthers: false,
    isOwed: outOf > 0,
    says: { is: "scored", outOf, points },
  });
}

/** One stay of a student in one column, from what a person wrote there and what the work itself says. */
function readCell({
  column,
  place,
  rows,
}: {
  column: ColumnRow;
  place: Place;
  rows: BookRows;
}): Cell {
  const { assignment, createdAt, hasMarks: hasOthers, markOf } = column;
  const { rules, toDayHere, work } = rows;
  const scale = findScale(rules, place);
  const mark = markOf.get(place.id) ?? null;

  const says = assignment && work.says(place.id, assignment);

  // A teacher asked a few for what's missing in their own column. Everyone still owes the mark itself.
  if (assignment && isByHand(column)) {
    return toCell({
      hasOthers,
      isAsked: says !== null,
      isOwed: wasIn(toDayHere(createdAt), place),
      mark,
      says: says?.is === "in" ? says : null,
      scale,
    });
  }

  const askedOn = toDayHere((assignment ?? { createdAt }).createdAt);
  const isOwed = (says !== null || assignment === null) && wasIn(askedOn, place);
  return toCell({ hasOthers, isAsked: assignment !== null, isOwed, mark, says, scale });
}

const HERE = new Set<Cell["state"]>(["excused", "given", "toCheck"]);

/**
 * What one student has in a column, once, whichever of their stays in its class it belongs to: whoever left
 * and came back has two. Null for someone who never was in it.
 */
export function readContribution({
  column,
  rows,
  stays,
}: {
  column: ColumnRow;
  rows: BookRows;
  /** Theirs in the column's class, the first one first. */
  stays: readonly Place[];
}): Contribution | null {
  const last = stays.at(-1);

  if (!last) {
    return null;
  }

  const { assignmentId, id: columnId, markOf, title, weight } = column;

  const base = {
    assignmentId,
    columnId,
    kind: getKind(column),
    line: toLine(column),
    title,
    weight,
  };

  if (isHomework(column)) {
    const typed = stays.findLast(({ id }) => markOf.has(id)) ?? last;
    const mark = markOf.get(typed.id) ?? null;
    const scale = findScale(rows.rules, typed);
    const cell = readHomeworkCell({ column, mark, rows, scale, stays });
    return { ...base, cell, enrollmentId: typed.id };
  }

  const read = stays.map((place) => ({
    cell: readCell({ column, place, rows }),
    enrollmentId: place.id,
  }));

  const own =
    read.findLast(({ cell }) => HERE.has(cell.state)) ??
    read.findLast(({ cell }) => cell.state !== "notOwed") ??
    read.at(-1);

  return own ? { ...base, ...own } : null;
}
