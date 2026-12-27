import { type CourseFormat, CourseLevel } from "@zoonk/db/enums";

const LEVEL_ORDER = Object.values(CourseLevel);

/** An overview is a shorter course of its own, so it isn't part of the path to mastery. */
export const MASTERY_LEVELS: readonly CourseLevel[] = ["beginner", "intermediate", "advanced"];

/**
 * A plan's opening chapter or one goal's few skills can start a level nobody asked for whole, and
 * outlines ask for more chapters than this at every level on the path.
 */
export const MIN_LEVEL_CHAPTERS = 5;

/** Whether a level asked for whole still needs writing, given how many chapters it has. */
export function isLevelUnfinished({
  chapters,
  level,
}: {
  chapters: number;
  level: CourseLevel;
}): boolean {
  return chapters < (MASTERY_LEVELS.includes(level) ? MIN_LEVEL_CHAPTERS : 1);
}

/**
 * The Library's shared subject and language courses lead from Beginner to Advanced. An exam's course
 * follows the exam's subjects, and a learner's private course only their material.
 */
export const PATH_FORMATS: readonly CourseFormat[] = ["core", "language"];

/**
 * A course on the path to mastery covers every mastery level. The first outline writes what a
 * learner needs and the background writes the rest, so a level with no chapter yet still belongs
 * to it.
 */
export function listCourseLevels({
  format,
  written,
}: {
  format: CourseFormat;
  written: readonly CourseLevel[];
}): CourseLevel[] {
  const onPath =
    PATH_FORMATS.includes(format) && written.some((level) => MASTERY_LEVELS.includes(level));

  const levels = new Set([...written, ...(onPath ? MASTERY_LEVELS : [])]);

  return LEVEL_ORDER.filter((level) => levels.has(level));
}
