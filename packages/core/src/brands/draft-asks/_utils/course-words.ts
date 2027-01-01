import "server-only";
import { type LessonLine } from "@zoonk/ai/tasks/brands/translate-company-lesson";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { toCourseLine } from "../../lessons/_utils/course-line";

export type CourseWord = LessonLine & { id: string; of: "chapter" | "course" | "needs" };

/** What people already read changes only as its team approves it. */
const WAITING = {
  academyCourse: { position: { isNull: true } },
  archivedAt: { isNull: true },
} satisfies Filter<"courses">;

/**
 * What a course in another language still says in its original's words: its title, its line, what
 * people need first and its chapters' names. They're written beside a lesson's own lines, in one call.
 */
export async function findCourseWords({
  courseId,
  language,
  organizationId,
}: {
  courseId: string | undefined;
  language: string;
  organizationId: string;
}): Promise<CourseWord[]> {
  const place = courseId
    ? await db.query.academyCourses.findFirst({
        where: {
          course: { ...WAITING, language, organizationId },
          courseId,
          originalId: { isNotNull: true },
        },
        with: {
          course: { with: { courseChapters: { with: { chapter: true } } } },
          original: { with: { course: { with: { courseChapters: { with: { chapter: true } } } } } },
        },
      })
    : undefined;

  if (!place?.original) {
    return [];
  }

  const { course, needs, original } = place;
  const { id, title } = course;
  const line = toCourseLine(course);

  const names = new Map(
    original.course.courseChapters.map(({ chapter }) => [chapter.id, chapter.title]),
  );

  return [
    ...(title === original.course.title
      ? [{ id, kind: "title" as const, of: "course" as const, text: title }]
      : []),
    ...(line !== null && line === toCourseLine(original.course)
      ? [{ id, kind: "line" as const, of: "course" as const, text: line }]
      : []),
    ...(needs !== null && needs === original.needs
      ? [{ id, kind: "line" as const, of: "needs" as const, text: needs }]
      : []),
    ...course.courseChapters.flatMap(({ chapter }) =>
      chapter.originalId && names.get(chapter.originalId) === chapter.title
        ? [{ id: chapter.id, kind: "title" as const, of: "chapter" as const, text: chapter.title }]
        : [],
    ),
  ];
}

/** Puts each where it goes, in the order they were listed. One its team changed meanwhile stays. */
export async function saveCourseWords({
  organizationId,
  said,
  words,
}: {
  organizationId: string;
  said: readonly string[];
  words: readonly CourseWord[];
}): Promise<void> {
  await Promise.all(
    words.map(({ id, kind, of, text }, index) => {
      const written = said[index] ?? text;
      const title = { normalizedTitle: normalizeString(written), title: written };

      if (of === "chapter") {
        return db
          .update(tables.chapters)
          .set(title)
          .where(matching.chapters({ homeCourse: WAITING, id, organizationId, title: text }));
      }

      if (of === "needs") {
        return db
          .update(tables.academyCourses)
          .set({ needs: written })
          .where(
            matching.academyCourses({
              course: { archivedAt: { isNull: true }, organizationId },
              courseId: id,
              needs: text,
              position: { isNull: true },
            }),
          );
      }

      return kind === "title"
        ? db
            .update(tables.courses)
            .set(title)
            .where(matching.courses({ ...WAITING, id, organizationId, title: text }))
        : db
            .update(tables.courses)
            .set({ description: written })
            .where(matching.courses({ ...WAITING, description: text, id, organizationId }));
    }),
  );
}
