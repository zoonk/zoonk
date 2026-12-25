import "server-only";

/**
 * A lesson an exam's course teaches of a language. Skills are shared between learning a language and
 * preparing an exam on it, so whatever finds a lesson by its skill keeps these for people whose plan
 * has them.
 */
export const EXAM_LANGUAGE_LESSON_WHERE = {
  homeChapter: { homeCourse: { format: { in: ["core" as const, "exam" as const] } } },
  targetLanguage: { not: null },
};
