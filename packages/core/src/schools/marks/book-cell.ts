import "server-only";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { isOpenOnDay } from "../access/school-day";
import { isBySkill } from "../places/passing-rule";
import { type Scale } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { isSameScale } from "../places/scale-values";
import { type YearRules } from "../places/year-schema";
import { readTestRules } from "../tests/test-rules";
import { type BookRows, type ColumnRow, type Place } from "./book-rows";
import { type Cell, type ColumnKind, toCell } from "./cell";
import { type Contribution } from "./closed-term";
import { type BookColumn, getKind, isByHand, isHomework, toLine } from "./mark-columns";

export function findScale(
  { scales, stages }: Pick<YearRules, "scales" | "stages">,
  { gradeKey }: Pick<Place, "gradeKey">,
): Scale | null {
  return ruleFor({ grade: gradeKey, rules: scales, stages });
}

type ScaleRules = Pick<YearRules, "reportCard" | "scales" | "stages">;

/** What a column of this kind is marked on in a grade: a habit's own levels, and the grade's scale for the rest. */
export function findColumnScale(
  rules: ScaleRules,
  { gradeKey }: Pick<Place, "gradeKey">,
  kind: ColumnKind,
): Scale | null {
  if (kind !== "habit") {
    return findScale(rules, { gradeKey });
  }

  const { reportCard, stages } = rules;
  const habits = ruleFor({ grade: gradeKey, rules: reportCard.habits, stages });
  return habits && { key: "habits", kind: "levels", levels: habits.levels };
}

/**
 * What one grade is marked on in a column. An official skill is only for the grades it's of, and only where each
 * skill has a level, so in a class of several grades nobody else has anything to be marked on there.
 */
export function findCellScale(
  rules: ScaleRules,
  { gradeKey }: Pick<Place, "gradeKey">,
  { gradeKeys, kind }: Pick<BookColumn, "gradeKeys" | "kind">,
): Scale | null {
  const isAnothers =
    kind === "skill" && !(gradeKeys?.includes(gradeKey) && isBySkill({ grade: gradeKey, rules }));

  return isAnothers ? null : findColumnScale(rules, { gradeKey }, kind);
}

/** Whether a grade owes nothing in a column that counts for the subject, since each skill has a level instead. */
function isWithoutSubject(
  rules: ScaleRules,
  { gradeKey }: Pick<Place, "gradeKey">,
  kind: ColumnKind,
): boolean {
  return kind !== "habit" && kind !== "skill" && isBySkill({ grade: gradeKey, rules });
}

/**
 * Whether two grades mark this kind of column on the same scale, so what was earned in one can be read, and
 * added up, in the other.
 */
export function haveOneScale(
  rules: ScaleRules,
  [one, other]: readonly [Pick<Place, "gradeKey">, Pick<Place, "gradeKey">],
  kind: ColumnKind = "byHand",
): boolean {
  return isSameScale(findColumnScale(rules, one, kind), findColumnScale(rules, other, kind));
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
        parseIsoDay(term.starts) <= day &&
        day <= parseIsoDay(term.ends) &&
        isOpenOnDay(place, day)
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
    says: { is: "scored", outOf, points, workId: null },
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
  const kind = getKind(column);
  const scale = findCellScale(rules, place, { gradeKeys: column.gradeKeys, kind });
  const mark = markOf.get(place.id) ?? null;

  // What a person wrote stays. A test the whole class took is only a mark for the grades that add marks up.
  if (isWithoutSubject(rules, place, kind)) {
    return toCell({ hasOthers, isOwed: false, mark, says: null, scale });
  }

  const says = assignment && work.says(place.id, assignment);

  // A teacher asked a few for what's missing in their own column. Everyone still owes the mark itself.
  if (assignment && isByHand(column)) {
    return toCell({
      hasOthers,
      isAsked: says !== null,
      isOwed: isOpenOnDay(place, toDayHere(createdAt)),
      mark,
      says: says?.is === "in" ? says : null,
      scale,
    });
  }

  // A test is asked on its day, which may be long after its questions were written, and on the last of several
  // for whoever came in between.
  const isOverDays = assignment?.kind === "test" && readTestRules(assignment.rules).isOverDays;
  const askedAt = isOverDays ? assignment.dueAt : assignment?.opensAt;
  const askedOn = toDayHere(askedAt ?? assignment?.createdAt ?? createdAt);
  const isOwed = (says !== null || assignment === null) && isOpenOnDay(place, askedOn);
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

  if (isHomework(column) && !isWithoutSubject(rows.rules, last, base.kind)) {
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
