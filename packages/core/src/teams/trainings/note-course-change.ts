import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type FixUnit } from "../../content-fixes/_utils/resolved-change";
import { type SystemDb, systemDb } from "../access/system-db";
import { reopenUntaughtPoints } from "./points/place-points";

type Changed = {
  /** Somebody typed it, so they saw what they changed. */
  byHand: boolean;
  changes: readonly { id: string; model: string; op: string }[];
  organizationId: string;
  /** What it touched, the course and the chapters around it included. */
  units: readonly FixUnit[];
};

function idsOf(units: readonly FixUnit[], kind: FixUnit["kind"]): string[] {
  return [...new Set(units.flatMap((unit) => (unit.kind === kind ? [unit.id] : [])))];
}

/** A course made, taken out or put back whole changes no other language of its training. */
function listWholeCourses(changes: Changed["changes"]): string[] {
  return changes.flatMap(({ id, model, op }) =>
    model === "Course" && (op === "archive" || op === "create" || op === "restore") ? [id] : [],
  );
}

/** A training goes with its last course and comes back with it, as a draft somebody reads again. */
async function followArchive(
  tx: TransactionClient,
  { changes, db }: { changes: Changed["changes"]; db: SystemDb },
): Promise<void> {
  const courseIds = listWholeCourses(changes);

  if (courseIds.length === 0) {
    return;
  }

  const trainings = await db.teamsTraining.findMany({
    include: { editions: true },
    where: { editions: { some: { courseId: { in: courseIds } } } },
  });

  const open = await tx.course.findMany({
    select: { id: true },
    where: {
      archivedAt: null,
      id: { in: trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId)) },
    },
  });

  const openIds = new Set(open.map(({ id }) => id));

  const isKept = ({ editions }: (typeof trainings)[number]) =>
    editions.some(({ courseId }) => openIds.has(courseId));

  const kept = trainings.filter((training) => isKept(training)).map(({ id }) => id);
  const ids = trainings.map(({ id }) => id);

  await db.teamsTraining.updateMany({
    data: { state: "retired" },
    where: { id: { in: ids, notIn: kept } },
  });

  await db.teamsTraining.updateMany({
    data: { state: "draft" },
    where: { id: { in: kept }, state: "retired" },
  });
}

/**
 * What a change to a course means for its training, in the write that applies it: whatever an AI changed has to
 * be read again, and the other languages don't say the same until somebody brings them up to date.
 */
export async function noteCourseChange(
  tx: TransactionClient,
  { byHand, changes, organizationId, units }: Changed,
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const lessonIds = idsOf(units, "lesson");
  await followArchive(tx, { changes, db });
  await reopenUntaughtPoints(tx, { lessonIds, organizationId });

  const courses = await tx.course.findMany({
    select: { id: true },
    where: {
      OR: [
        { id: { in: idsOf(units, "course") } },
        { homeChapters: { some: { id: { in: idsOf(units, "chapter") } } } },
        { homeChapters: { some: { homeLessons: { some: { id: { in: lessonIds } } } } } },
      ],
      organizationId,
    },
  });

  const changed = await db.teamsEdition.findMany({
    where: { courseId: { in: courses.map(({ id }) => id), notIn: listWholeCourses(changes) } },
  });

  if (changed.length === 0) {
    return;
  }

  if (!byHand) {
    await Promise.all(
      changed.map(({ id, readLessonIds }) =>
        db.teamsEdition.updateMany({
          data: { readLessonIds: readLessonIds.filter((read) => !lessonIds.includes(read)) },
          where: { id },
        }),
      ),
    );
  }

  await db.teamsEdition.updateMany({
    data: { behindSince: new Date() },
    where: {
      behindSince: null,
      id: { notIn: changed.map(({ id }) => id) },
      trainingId: { in: changed.map(({ trainingId }) => trainingId) },
    },
  });
}
