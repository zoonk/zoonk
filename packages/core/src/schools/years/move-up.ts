import { normalizeString } from "@zoonk/utils/string";
import { type Stage } from "../places/place-schema";

export type ClassToMove = { gradeKeys: string[]; id: string; name: string };
export type StudentToMove = { classId: string; gradeKey: string; id: string; personId: string };

/** Where a student is next year: a class and a grade in it, or nowhere here. */
export type NextPlace = { classId: string; gradeKey: string } | null;

function listGradeKeys(stages: Stage[]): string[] {
  return stages.flatMap(({ grades }) => grades.map(({ key }) => key));
}

export function getNextGrade({ grade, stages }: { grade: string; stages: Stage[] }): string | null {
  const keys = listGradeKeys(stages);
  const place = keys.indexOf(grade);
  return place === -1 ? null : (keys[place + 1] ?? null);
}

/** What tells 6A from 6B: its name without the grade's number. */
function getLetter(name: string): string {
  return normalizeString(name)
    .replaceAll(/\d+\s*[ºª°.]?/gu, "")
    .trim();
}

const MAX_NAME = 40;

/** "7B" as "8B", for a class that goes on into a new one. Null when the school already has an 8B. */
export function nameNextClass({
  from,
  grade,
  next,
  taken,
}: {
  from: string;
  grade: string;
  next: string;
  taken: ReadonlySet<string>;
}): string | null {
  const name = from.replace(
    new RegExp(String.raw`(?<!\d)${RegExp.escape(grade)}(?!\d)`, "u"),
    next,
  );
  // "Fourth" has no number to change.
  const named = name === from ? `${from} ${next}`.slice(-MAX_NAME).trim() : name;
  return taken.has(named) ? null : named;
}

/** The classes that have the next grade, for whoever has to say which. */
export function listNextClasses({
  classes,
  grade,
  stages,
}: {
  classes: readonly ClassToMove[];
  grade: string;
  stages: Stage[];
}): ClassToMove[] {
  const next = getNextGrade({ grade, stages });
  return next === null ? [] : classes.filter(({ gradeKeys }) => gradeKeys.includes(next));
}

/**
 * The class a group goes to next year: the one with its letter in the next grade, the same one where grades
 * sit together, or the only one there is. "unclear" is the office's to say. With no class for it, "new"
 * goes on into one while the stage does, and null is where the school ends.
 */
export function findNextClass({
  classes,
  from,
  grade,
  stages,
}: {
  classes: readonly ClassToMove[];
  from: ClassToMove;
  grade: string;
  stages: Stage[];
}): { classId: string; gradeKey: string } | "new" | "unclear" | null {
  const next = getNextGrade({ grade, stages });
  const choices = listNextClasses({ classes, grade, stages });
  const [only] = choices;

  if (next === null) {
    return null;
  }

  if (!only) {
    const stage = stages.find(({ grades }) => grades.some(({ key }) => key === grade));
    return stage?.grades.some(({ key }) => key === next) ? "new" : null;
  }

  const letter = getLetter(from.name);
  const alike = choices.filter(({ name }) => getLetter(name) === letter);

  const found =
    choices.find(({ id }) => id === from.id) ??
    (alike.length === 1 ? alike[0] : undefined) ??
    (choices.length === 1 ? only : undefined);

  return found ? { classId: found.id, gradeKey: next } : "unclear";
}
