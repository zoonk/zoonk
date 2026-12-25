import "server-only";
import { type TeamsOwnPart, db, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { inTurn } from "../../_utils/in-turn";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { giveWhatWaited } from "../giving/give-what-waited";
import { findTeachableCourse, listFirstLessons } from "../trainings/find-teachable-course";
import { finishWork, holdWork } from "../work/finish-work";

async function goOnWithout({ id, organizationId, workId }: TeamsOwnPart): Promise<void> {
  await db.transaction(async (tx) => {
    if (workId) {
      await holdWork(tx, { organizationId, workId });
    }

    await systemDb(tx, organizationId)
      .delete(tables.teamsOwnParts)
      .where(matching.teamsOwnParts({ id, lessonVersion: { isNull: true } }));

    if (workId) {
      await finishWork(tx, { now: new Date(), organizationId, workId });
    }
  });
}

/**
 * One of Zoonk's lessons that kept failing our checks is never written. Whoever waited for it goes on without it, and
 * is done when it was all they had left.
 */
async function dropSetAside(lessonIds: readonly string[]): Promise<void> {
  const setAside = await db.query.lessons.findMany({
    columns: { id: true },
    where: {
      id: { in: [...lessonIds] },
      organizationId: { isNull: true },
      setAsideAt: { isNotNull: true },
    },
  });

  const parts =
    setAside.length === 0
      ? []
      : await everyCompanyDb(db).query.teamsOwnParts.findMany({
          where: {
            lessonId: { in: setAside.map(({ id }) => id) },
            lessonVersion: { isNull: true },
          },
        });

  // One after another, since somebody can wait for two of them.
  await inTurn(parts, (part) => goOnWithout(part));
}

/**
 * Internal workflow bridge: whoever was given a course that waited for these lessons gets it now. One of
 * Zoonk's is ready for every company that gave it, whichever paid. A course still being read before
 * somebody's yes stays a draft, and so does another language nobody read.
 */
export async function settleLibraryEditions(lessonIds: readonly string[]): Promise<void> {
  await dropSetAside(lessonIds);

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
