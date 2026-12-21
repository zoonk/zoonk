import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { type CourseFormat } from "@zoonk/db/enums";

/**
 * Which case a course page makes, from the catalog's own data: an exam's page leads with getting
 * ready for it, a language's with saying it, a course with no lessons yet with what happens after
 * the press, every other course with starting at your level.
 */
export type CourseKind = "course" | "exam" | "language" | "new";

export function getCourseKind({
  format,
  outline,
}: {
  format: CourseFormat;
  outline: LibraryOutline;
}): CourseKind {
  const hasLessons = outline.levels.some((band) =>
    band.chapters.some((chapter) => chapter.lessons.length > 0),
  );

  if (!hasLessons) {
    return "new";
  }

  if (format === "exam") {
    return "exam";
  }

  return format === "language" ? "language" : "course";
}
