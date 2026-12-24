import "server-only";
import { prisma } from "@zoonk/db";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { findTeachableCourse } from "../trainings/find-teachable-course";

/**
 * Internal workflow bridge: once lessons are written, whoever was given a course that waited for them can take it.
 * One of Zoonk's is ready for every company that gave it, whichever paid. A course still being read before
 * somebody's yes stays a draft, and so does another language nobody read.
 */
export async function settleLibraryEditions(lessonIds: readonly string[]): Promise<void> {
  const placed = await prisma.chapterLesson.findMany({
    select: { chapter: { select: { courses: { select: { courseId: true } } } } },
    where: { lessonId: { in: [...lessonIds] } },
  });

  const courseIds = placed.flatMap(({ chapter }) =>
    chapter.courses.map(({ courseId }) => courseId),
  );

  const waiting = await everyCompanyDb(prisma).teamsEdition.findMany({
    where: { courseId: { in: courseIds }, readyAt: null, training: { state: "ready" } },
  });

  await Promise.all(
    waiting.map(async ({ chapterIds, courseId, id, organizationId }) => {
      const course = await findTeachableCourse(prisma, { chapterIds, courseId, organizationId });

      if (course && !course.isOwn && course.lessons.every(({ isWritten }) => isWritten)) {
        await systemDb(prisma, organizationId).teamsEdition.updateMany({
          data: { readyAt: new Date() },
          where: { id, readyAt: null },
        });
      }
    }),
  );
}
