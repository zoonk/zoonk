import "server-only";
import { toDate } from "../day/day-date";
import { type Scale } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";
import { type BookRows, type ColumnRow, type Place } from "./book-rows";
import { type Cell, toCell } from "./cell";
import { isByHand, isHomework } from "./mark-columns";

export function findScale(
  { scales, stages }: Pick<YearRules, "scales" | "stages">,
  { gradeKey }: Pick<Place, "gradeKey">,
): Scale | null {
  return ruleFor({ grade: gradeKey, rules: scales, stages });
}

function wasIn(day: Date, { endsOn, startsOn }: Pick<Place, "endsOn" | "startsOn">): boolean {
  return startsOn <= day && (endsOn === null || day <= endsOn);
}

/** How much of what a student was given in the term they did, as a mark. */
function readHomeworkCell({
  column: { classSubjectId, termKey },
  place,
  rows: { homework, rules, toDayHere, work },
  ...shared
}: Pick<Parameters<typeof toCell>[0], "mark" | "scale"> & {
  column: ColumnRow;
  place: Place;
  rows: BookRows;
}): Cell {
  const term = rules.terms.find(({ key }) => key === termKey);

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

  const { done, of } = work.countHomework(place.id, given);
  const says = { is: "scored", outOf: of, points: done } as const;
  return toCell({ ...shared, hasOthers: false, isOwed: of > 0, says });
}

/** One student in one column, from what a person wrote there and what the work itself says. */
export function readCell({
  column,
  place,
  rows,
}: {
  column: ColumnRow;
  place: Place;
  rows: BookRows;
}): Cell {
  const { assignment, createdAt, marks } = column;
  const { rules, toDayHere, work } = rows;
  const scale = findScale(rules, place);
  const mark = marks.find(({ enrollmentId }) => enrollmentId === place.id) ?? null;
  const hasOthers = marks.some(({ level, number }) => (level ?? number) !== null);

  if (isHomework(column)) {
    return readHomeworkCell({ column, mark, place, rows, scale });
  }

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
