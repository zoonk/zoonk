import { type CourseFormat } from "@zoonk/db/enums";

/**
 * Which case a course page makes, from the catalog's own data: an exam's page leads with getting
 * ready for it, a language's with saying it, a course with no lessons yet with what happens after
 * the press, every other course with starting at your level.
 */
export type CourseKind = "course" | "exam" | "language" | "new";

export function getCourseKind({
  format,
  lessonCount,
}: {
  format: CourseFormat;
  lessonCount: number;
}): CourseKind {
  if (lessonCount === 0) {
    return "new";
  }

  if (format === "exam") {
    return "exam";
  }

  return format === "language" ? "language" : "course";
}
