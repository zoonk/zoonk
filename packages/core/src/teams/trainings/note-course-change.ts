import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type FixUnit } from "../../content-fixes/_utils/resolved-change";
import { systemDb } from "../access/system-db";
import { changeBrief } from "./brief";
import { lockTraining } from "./lock-training";
import { reopenUntaughtPoints } from "./points/place-points";
import { putAway } from "./put-away";

type Changed = {
  byHand: boolean;
  changes: readonly { id: string; model: string; op: string }[];
  deciderId: string;
  now: Date;
  organizationId: string;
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

type Whole = Pick<Changed, "changes" | "deciderId" | "now" | "organizationId">;

async function readWholeTrainings(
  tx: TransactionClient,
  { changes, op, organizationId }: Whole & { op: "archive" | "restore" },
) {
  const courseIds = listWholeCourses(changes.filter((change) => change.op === op));

  if (courseIds.length === 0) {
    return [];
  }

  const trainings = await systemDb(tx, organizationId).teamsTraining.findMany({
    include: { editions: true },
    where: { editions: { some: { courseId: { in: courseIds } } } },
  });

  const there = await tx.course.findMany({
    select: { id: true },
    where: {
      archivedAt: null,
      id: { in: trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId)) },
    },
  });

  const ids = new Set(there.map(({ id }) => id));

  return trainings.map(({ editions, id, state }) => ({
    id,
    isRetired: state === "retired",
    isThere: editions.some(({ courseId }) => ids.has(courseId)),
  }));
}

/** A training is put away with its last course and comes back with it, as a draft somebody reads again. */
async function followArchive(tx: TransactionClient, whole: Whole): Promise<void> {
  const { deciderId: userId, now, organizationId } = whole;
  const archived = await readWholeTrainings(tx, { ...whole, op: "archive" });
  const gone = archived.filter(({ isRetired, isThere }) => !isRetired && !isThere);

  await gone.reduce<Promise<void>>(async (earlier, { id: trainingId }) => {
    await earlier;
    await lockTraining(tx, { organizationId, trainingId });
    await putAway(tx, { now, organizationId, trainingId, userId });
  }, Promise.resolve());

  const restored = await readWholeTrainings(tx, { ...whole, op: "restore" });

  await systemDb(tx, organizationId).teamsTraining.updateMany({
    data: { state: "draft" },
    where: { id: { in: restored.map(({ id }) => id) }, state: "retired" },
  });
}

/**
 * In the write that applies it: whatever an AI changed has to be read again, and the other languages don't
 * say the same until somebody brings them up to date.
 */
export async function noteCourseChange(
  tx: TransactionClient,
  { byHand, changes, deciderId, now, organizationId, units }: Changed,
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const lessonIds = idsOf(units, "lesson");
  await followArchive(tx, { changes, deciderId, now, organizationId });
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

  const editedAt = Object.fromEntries(lessonIds.map((id) => [id, now.toISOString()]));

  await [...new Set(changed.map(({ trainingId }) => trainingId))].reduce<Promise<unknown>>(
    async (earlier, trainingId) => {
      await earlier;

      return changeBrief(tx, {
        change: (brief) => ({ editedAt: { ...brief.editedAt, ...editedAt } }),
        organizationId,
        trainingId,
      });
    },
    Promise.resolve(),
  );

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
