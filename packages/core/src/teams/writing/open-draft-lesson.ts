import "server-only";
import { prisma } from "@zoonk/db";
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

  const lesson = await prisma.lesson.findUniqueOrThrow({
    include: { homeChapter: { select: { homeCourseId: true } } },
    where: { id: lessonId },
  });

  const courseId = lesson.homeChapter?.homeCourseId;

  if (!lesson.organizationId || !courseId) {
    return earlier;
  }

  const db = systemDb(prisma, lesson.organizationId);
  const editions = await db.teamsEdition.findMany({ where: { courseId } });

  await Promise.all(
    editions.map(({ id, readLessonIds }) =>
      db.teamsEdition.updateMany({
        data: { readLessonIds: readLessonIds.filter((read) => read !== lessonId) },
        where: { id },
      }),
    ),
  );

  return earlier;
}
