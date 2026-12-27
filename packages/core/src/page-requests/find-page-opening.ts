import "server-only";
import { asc, db } from "@zoonk/db";
import { findExamLessons } from "../exams/page/exam-lessons";

/** Internal workflow bridge. The lesson a page opens with, the first a stranger sees of it. */
export async function findPageOpening(courseId: string): Promise<string | null> {
  const course = await db.query.courses.findFirst({
    columns: { examBlueprintId: true, language: true },
    where: { id: courseId },
    with: {
      courseChapters: {
        columns: {},
        limit: 1,
        orderBy: (row) => [asc(row.level), asc(row.position)],
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: { columns: { lessonId: true }, limit: 1, orderBy: { position: "asc" } },
            },
          },
        },
      },
    },
  });

  if (course?.examBlueprintId) {
    const [lesson] = await findExamLessons({
      examBlueprintId: course.examBlueprintId,
      language: course.language,
    });

    return lesson?.id ?? null;
  }

  return course?.courseChapters[0]?.chapter.lessons[0]?.lessonId ?? null;
}
