import "server-only";
import { db, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { giveWhatWaited } from "../giving/give-what-waited";
import { findTeachableCourse, listFirstLessons } from "../trainings/find-teachable-course";

/**
 * Internal workflow bridge: whoever was given a course that waited for these lessons gets it now. One of
 * Zoonk's is ready for every company that gave it, whichever paid. A course still being read before
 * somebody's yes stays a draft, and so does another language nobody read.
 */
export async function settleLibraryEditions(lessonIds: readonly string[]): Promise<void> {
  const placed = await db.query.chapterLessons.findMany({
    columns: {},
    where: { lessonId: { in: [...lessonIds] } },
    with: { chapter: { columns: {}, with: { courses: { columns: { courseId: true } } } } },
  });

  const courseIds = placed.flatMap(({ chapter }) =>
    chapter.courses.map(({ courseId }) => courseId),
  );

  const waiting = await everyCompanyDb(db).query.teamsEditions.findMany({
    where: {
      OR: [{ readyAt: { isNull: true } }, { readyAt: { gt: new Date(Date.now() - MS_PER_HOUR) } }],
      courseId: { in: [...courseIds] },
      training: { state: "ready" },
    },
  });

  await Promise.all(
    waiting.map(async ({ chapterIds, courseId, id, organizationId, trainingId }) => {
      const course = await findTeachableCourse(db, { chapterIds, courseId, organizationId });

      if (course?.isCatalog && listFirstLessons(course).every(({ isWritten }) => isWritten)) {
        await systemDb(db, organizationId)
          .update(tables.teamsEditions)
          .set({ readyAt: new Date() })
          .where(matching.teamsEditions({ id, readyAt: { isNull: true } }));

        await giveWhatWaited({ organizationId, trainingId });
      }
    }),
  );
}
