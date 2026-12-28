import { type LibraryOutline } from "@/data/catalog/resolve-catalog-route";
import { type CourseFormat } from "@zoonk/db/enums";

/**
 * Which case a course page makes, from the catalog's own data: an exam's page leads with getting
 * ready for it, whether or not its subjects have lessons yet, a language's with saying it, an instrument's with how it listens, a course with no
 * lessons yet with what happens after the press, every other course with starting at your level.
 */
export type CourseKind = "course" | "exam" | "instrument" | "language" | "new";

export function getCourseKind({
  format,
  outline,
}: {
  format: CourseFormat;
  outline: LibraryOutline;
}): CourseKind {
  if (format === "exam") {
    return "exam";
  }

  const hasLessons = outline.levels.some((band) =>
    band.chapters.some((chapter) => chapter.lessons.length > 0),
  );

  if (!hasLessons) {
    return "new";
  }

  return format === "instrument" || format === "language" ? format : "course";
}
