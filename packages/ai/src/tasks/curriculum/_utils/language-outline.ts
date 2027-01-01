import { z } from "zod";
import { type CourseOutlineParams } from "../course-outline";
import { countReadingChapters } from "../language-course-rules";
import { toChapterSchema } from "./course-outline-schema";

type OutlinePair = Pick<
  CourseOutlineParams,
  "chaptersBefore" | "exams" | "language" | "level" | "targetLanguage" | "withoutTools"
>;

/**
 * A course of situations. One written for an exam's skills in a language follows those instead, and
 * an overview is about the language.
 */
export function teachesSituations(params: OutlinePair): boolean {
  return (
    Boolean(params.targetLanguage) &&
    params.level !== "overview" &&
    !params.exams?.length &&
    !params.withoutTools
  );
}

export function toReadingChapters(params: OutlinePair): number {
  return teachesSituations(params)
    ? countReadingChapters({ ...params, before: params.chaptersBefore })
    : 0;
}

export function toOutlineSchema(params: OutlinePair) {
  const chapter = toChapterSchema({
    readingChapters: toReadingChapters(params),
    scene: teachesSituations(params),
  });

  return z.object({ chapters: z.array(chapter) });
}
