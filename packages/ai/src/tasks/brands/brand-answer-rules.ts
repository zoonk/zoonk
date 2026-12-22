import { normalizeString } from "@zoonk/utils/string";
import { type CourseOutline } from "../curriculum/_utils/normalize-course-outline";

const MIN_ANSWER_LESSONS = 4;
export const MAX_ANSWER_LESSONS = 10;

export type BrandAnswer = CourseOutline["chapters"][number];

/** How a company works, once for all its jobs, so what one job asks for keeps most of the ten. */
export const CULTURE_LESSONS = { max: 3, min: 2 } as const;

/** What a job's own lessons may take, beside the culture lessons already placed before them. */
export function getOpeningLessons(cultureLessons: number) {
  return {
    max: MAX_ANSWER_LESSONS - cultureLessons,
    min: Math.max(3, MIN_ANSWER_LESSONS - cultureLessons),
  };
}

type Path = Pick<BrandAnswer, "lessons">;

/** One line per flaw, worded for the model that writes the path again. */
export function findPathFlaws({
  lessons,
  max,
  min,
}: Path & { max: number; min: number }): string[] {
  const titles = lessons.map((lesson) => normalizeString(lesson.title));

  return [
    lessons.length < min && `It had ${lessons.length} lessons; a path has at least ${min}.`,
    lessons.length > max && `It had ${lessons.length} lessons; a path has at most ${max}.`,
    new Set(titles).size !== titles.length && "Two lessons had the same title.",
    lessons.some((lesson) => lesson.skills.length === 0) && "A lesson taught no skill.",
  ].filter((flaw) => typeof flaw === "string");
}

export function findBrandAnswerFlaws({ lessons }: Path): string[] {
  return findPathFlaws({ lessons, max: MAX_ANSWER_LESSONS, min: MIN_ANSWER_LESSONS });
}
