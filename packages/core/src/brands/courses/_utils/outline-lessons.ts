import "server-only";
import { asc, db } from "@zoonk/db";

/** A course's lessons in its order, whether anyone wrote them or not. */
export async function listOutlineLessons({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId: string;
}): Promise<{ id: string }[]> {
  const chapters = await db.query.courseChapters.findMany({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { course: { organizationId }, courseId },
    with: {
      chapter: {
        columns: {},
        with: { lessons: { columns: { lessonId: true }, orderBy: { position: "asc" } } },
      },
    },
  });

  return chapters.flatMap(({ chapter }) =>
    chapter.lessons.map(({ lessonId }) => ({ id: lessonId })),
  );
}
