import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { giveWhatWaited } from "../giving/give-what-waited";
import { findTeachableCourse, listFirstLessons } from "../trainings/find-teachable-course";

/**
 * Internal workflow bridge: whoever was given a course that waited for these lessons gets it now. One of
 * Zoonk's is ready for every company that gave it, whichever paid. A course still being read before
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
    where: {
      // Whatever stopped between a course being ready and people getting it runs again within the hour.
      OR: [{ readyAt: null }, { readyAt: { gt: new Date(Date.now() - MS_PER_HOUR) } }],
      courseId: { in: courseIds },
      training: { state: "ready" },
    },
  });

  await Promise.all(
    waiting.map(async ({ chapterIds, courseId, id, organizationId, trainingId }) => {
      const course = await findTeachableCourse(prisma, { chapterIds, courseId, organizationId });

      if (course?.isCatalog && listFirstLessons(course).every(({ isWritten }) => isWritten)) {
        await systemDb(prisma, organizationId).teamsEdition.updateMany({
          data: { readyAt: new Date() },
          where: { id, readyAt: null },
        });

        await giveWhatWaited({ organizationId, trainingId });
      }
    }),
  );
}
