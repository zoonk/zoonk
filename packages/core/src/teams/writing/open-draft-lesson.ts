import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type EarlierLesson, openWrittenLesson } from "../../brands/changes/approved-rewrites";
import { systemDb } from "../access/system-db";

/**
 * Internal workflow bridge: whoever had read the lesson read other words, so it's unread from the moment
 * nobody can open it.
 */
export async function openDraftLesson({
  lessonId,
  run,
}: {
  lessonId: string;
  run: string;
}): Promise<EarlierLesson | null> {
  const earlier = await openWrittenLesson({ lessonId, run });

  if (!earlier) {
    return null;
  }

  const lesson = foundRow(
    await db.query.lessons.findFirst({
      where: { id: lessonId },
      with: { homeChapter: { columns: { homeCourseId: true } } },
    }),
  );

  const courseId = lesson.homeChapter?.homeCourseId;

  if (!lesson.organizationId || !courseId) {
    return earlier;
  }

  const client = systemDb(db, lesson.organizationId);
  const editions = await client.query.teamsEditions.findMany({ where: { courseId } });

  await Promise.all(
    editions.map(({ id, readLessonIds }) =>
      client
        .update(tables.teamsEditions)
        .set({ readLessonIds: readLessonIds.filter((read) => read !== lessonId) })
        .where(eq(tables.teamsEditions.id, id)),
    ),
  );

  return earlier;
}
