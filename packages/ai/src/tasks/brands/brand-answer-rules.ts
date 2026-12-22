import { normalizeString } from "@zoonk/utils/string";
import { type CourseOutline } from "../curriculum/_utils/normalize-course-outline";

const MIN_ANSWER_LESSONS = 4;
export const MAX_ANSWER_LESSONS = 10;

export type BrandAnswer = CourseOutline["chapters"][number];

/** One line per flaw, worded for the model that writes the path again. */
export function findBrandAnswerFlaws({ lessons }: Pick<BrandAnswer, "lessons">): string[] {
  const titles = lessons.map((lesson) => normalizeString(lesson.title));

  return [
    lessons.length < MIN_ANSWER_LESSONS &&
      `It had ${lessons.length} lessons; a path has at least ${MIN_ANSWER_LESSONS}.`,
    lessons.length > MAX_ANSWER_LESSONS &&
      `It had ${lessons.length} lessons; a path has at most ${MAX_ANSWER_LESSONS}.`,
    new Set(titles).size !== titles.length && "Two lessons had the same title.",
    lessons.some((lesson) => lesson.skills.length === 0) && "A lesson taught no skill.",
  ].filter((flaw) => typeof flaw === "string");
}
