import "server-only";
import { db } from "@zoonk/db";
import { readOutline } from "./course-gap";

/**
 * A course's lessons in its order, whether anyone wrote them or not. A translation has the ones people
 * can open in its original, as it's now, and not one that left it since.
 */
export async function listOutlineLessons({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId: string;
}): Promise<{ id: string }[]> {
  const place = await db.query.academyCourses.findFirst({
    where: { course: { organizationId }, courseId },
  });

  if (!place) {
    return [];
  }

  const { language, originalId } = place;
  const chapters = await readOutline(db, originalId ?? courseId);
  const lessons = chapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson));

  return originalId
    ? lessons
        .filter(({ contentStatus }) => contentStatus === "completed")
        .flatMap(({ translations }) => translations.find((row) => row.language === language) ?? [])
    : lessons;
}
