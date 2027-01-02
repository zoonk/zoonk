import { normalizeString } from "@zoonk/utils/string";
import { isForGrownUps } from "../places/grown-ups";
import { type Stage } from "../places/place-schema";

export type ClassToMove = { gradeKeys: string[]; id: string; name: string };

function listGradeKeys(stages: Stage[]): string[] {
  return stages.flatMap(({ grades }) => grades.map(({ key }) => key));
}

export function getNextGrade({ grade, stages }: { grade: string; stages: Stage[] }): string | null {
  const keys = listGradeKeys(stages);

  // A university has no grade to go up to, and its students go on.
  if (isForGrownUps({ stages }) && keys.length === 1) {
    return keys.includes(grade) ? grade : null;
  }

  const place = keys.indexOf(grade);
  return place === -1 ? null : (keys[place + 1] ?? null);
}

type Grade = Stage["grades"][number];

function findGrade(stages: Stage[], key: string): Grade | undefined {
  return stages.flatMap(({ grades }) => grades).find((grade) => grade.key === key);
}

/** What its grade is called in a class's own name, such as "3ª série" in "3ª série A". */
function findGradeIn(name: string, grade: Grade | undefined) {
  return Object.entries(grade?.name ?? {}).find(([, said]) => name.includes(said));
}

/** What tells 6A from 6B: its name without its grade. */
function getLetter({ name, stages }: { name: string; stages: Stage[] }): string {
  const own = stages
    .flatMap(({ grades }) => grades)
    .flatMap((grade) => findGradeIn(name, grade)?.[1] ?? []);

  return normalizeString(own.reduce((left, said) => left.replace(said, ""), name))
    .replaceAll(/\d+\s*[ºª°.]?/gu, "")
    .trim();
}

const MAX_NAME = 40;

/**
 * "7B" as "8B", for a class that goes on into a new one. Where the numbers start again, as after "9º A", it takes
 * the grade's whole name: "1ª série A". Null when the school already has one.
 */
export function nameNextClass({
  from,
  grade: gradeKey,
  next: nextKey,
  stages,
  taken,
}: {
  from: string;
  grade: string;
  next: string;
  stages: Stage[];
  taken: ReadonlySet<string>;
}): string | null {
  const [grade, next] = [findGrade(stages, gradeKey), findGrade(stages, nextKey)];

  if (!grade || !next) {
    return null;
  }

  const [language, said] = findGradeIn(from, grade) ?? [];
  const nextName = next.name[language ?? ""] ?? Object.values(next.name).at(-1) ?? next.short;
  const goesOn = !Number(grade.short) || Number(next.short) === Number(grade.short) + 1;
  const number = RegExp.escape(grade.short);

  const name = said
    ? from.replace(said, nextName)
    : from.replace(
        new RegExp(String.raw`(?<!\d)${number}(?!\d)${goesOn ? "" : "[ºª°.]?"}`, "u"),
        goesOn ? next.short : nextName,
      );

  // "Fourth" has no number to change.
  const named = name === from ? `${from} ${next.short}`.slice(-MAX_NAME).trim() : name;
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
 * goes on into one while the stage does. After its last grade it's "unclear" in a school that has some of the
 * next stage, and null where the school ends.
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
    const inStage =
      stages.find(({ grades }) => grades.some(({ key }) => key === next))?.grades ?? [];

    const has = (key: string) => inStage.some((one) => one.key === key);

    if (has(grade)) {
      return "new";
    }

    return classes.some(({ gradeKeys }) => gradeKeys.some((key) => has(key))) ? "unclear" : null;
  }

  const letter = getLetter({ name: from.name, stages });
  const alike = choices.filter(({ name }) => getLetter({ name, stages }) === letter);

  const found =
    choices.find(({ id }) => id === from.id) ??
    (alike.length === 1 ? alike[0] : undefined) ??
    (choices.length === 1 ? only : undefined);

  return found ? { classId: found.id, gradeKey: next } : "unclear";
}
