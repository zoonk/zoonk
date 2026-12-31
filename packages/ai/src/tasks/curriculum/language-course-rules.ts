import { countReadingLessons } from "@zoonk/utils/reading-lessons";
import { type CourseLevel } from "./_utils/course-levels";
import rules from "./language-course-rules.prompt.md";

const MARKER = "{{LANGUAGE_COURSE_RULES}}";

type Writes = "graph" | "opening" | "outline";

function nameReadingChapters({
  readingChapters,
  writes,
}: {
  readingChapters: number;
  writes: Writes;
}): string {
  if (writes === "opening") {
    return "this chapter";
  }

  return Number.isFinite(readingChapters)
    ? `each of the first ${readingChapters} chapters you write`
    : "every chapter";
}

/**
 * How many chapters of a band still get a reading lesson: they're the first of a course from zero,
 * and `before` of its chapters are already written.
 */
export function countReadingChapters({
  before = 0,
  language,
  level,
  targetLanguage,
}: {
  before?: number;
  language: string;
  level: CourseLevel;
  targetLanguage?: string | null;
}): number {
  return level === "beginner" && targetLanguage
    ? Math.max(0, countReadingLessons({ readerLanguage: language, targetLanguage }) - before)
    : 0;
}

/**
 * The prompts that decide what a language course teaches read the same rules, each only for the
 * bands it writes: the skill graph calls a situation a skill, an outline a chapter, and the goal's
 * opening writes only its band's first one.
 */
export function withLanguageCourseRules({
  levels,
  readingChapters = 0,
  school = false,
  template,
  writes,
}: {
  levels: readonly CourseLevel[];
  /** How many of the chapters it writes, the first ones, end with a reading lesson. */
  readingChapters?: number;
  school?: boolean;
  template: string;
  writes: Writes;
}): { template: string; variants: Record<string, boolean> } {
  return {
    template: template
      .replace(MARKER, () => rules.trimEnd())
      .replaceAll("{{READING_CHAPTERS}}", () => nameReadingChapters({ readingChapters, writes })),
    variants: {
      above: levels.includes("intermediate") || levels.includes("advanced"),
      advanced: levels.includes("advanced"),
      beginner: levels.includes("beginner"),
      graph: writes === "graph",
      intermediate: levels.includes("intermediate"),
      opening: writes === "opening",
      outline: writes === "outline",
      reading: readingChapters > 0,
      school,
    },
  };
}
