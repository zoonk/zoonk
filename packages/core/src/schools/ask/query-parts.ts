import { FEWEST_STUDENTS } from "../results/small-groups";
import { type AnswerPart, type QueryContext } from "./query-answer";
import { getMove, roundShare } from "./read-change";
import { type SchoolQuery } from "./school-query";

/** A handful of students have no number: it would be a child's. */
export const hideFew = (part: AnswerPart & { students: number }): AnswerPart => {
  const { students, value, ...rest } = part;
  return { ...rest, value: students < FEWEST_STUDENTS ? null : value };
};

/** Nobody is pointed at when it's alone, when nothing sets one apart or when what was asked didn't happen. */
export function findPoint({
  parts,
  point,
}: {
  parts: readonly AnswerPart[];
  point: SchoolQuery["point"];
}) {
  const toScore = ({ before, value }: AnswerPart): number | null => {
    if (value === null || point === null) {
      return null;
    }

    if (point === "highest" || point === "lowest") {
      return point === "highest" ? value : -value;
    }

    return before !== null && getMove({ before, value }) === point
      ? Math.abs(value - before)
      : null;
  };

  const scored = parts
    .flatMap((part) => {
      const score = toScore(part);
      return score === null ? [] : [{ key: part.key, score: roundShare(score) }];
    })
    .toSorted((a, b) => b.score - a.score);

  const [first, second] = scored;
  return first && parts.length > 1 && first.score !== second?.score ? first.key : null;
}

export function nameGrade({ facts, say }: QueryContext, key: string): string {
  const grade = facts.grades.find((one) => one.key === key);
  return grade ? say(grade.name) : key;
}

export const nameClass = ({ facts }: QueryContext, id: string) =>
  facts.classes.find((one) => one.id === id)?.name ?? "";

export function nameKey(context: QueryContext, by: string, key: string): string | null {
  if (by === "class") {
    return nameClass(context, key);
  }

  return by === "grade" ? nameGrade(context, key) : null;
}

/** The school's own order for places and subjects, never by how they're doing, and time for days and months. */
export function inOrder<Row extends { key: string }>(
  { facts: { classes, grades } }: QueryContext,
  rows: readonly Row[],
): Row[] {
  const order = [
    ...grades.map(({ key }) => key),
    ...classes.map(({ id }) => id),
    ...classes.flatMap(({ subjects }) => subjects.map(({ key }) => key)),
  ];

  return rows.toSorted(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key) || a.key.localeCompare(b.key),
  );
}
