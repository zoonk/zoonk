import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { type FixUnit } from "../../content-fixes/_utils/resolved-change";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { markBehind } from "../languages/language-pair";
import { isMainLanguage } from "../writing/course-work";
import { dropWaitingLessons, readWaitedLessonId } from "../writing/waiting-lessons";
import { changeBrief, dateLessons, forgetLost, isGoing } from "./brief";
import { BY_HAND } from "./find-teachable-course";
import { EDITIONS_IN_ORDER } from "./in-order";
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

  const trainings = await systemDb(tx, organizationId).query.teamsTrainings.findMany({
    where: { editions: { courseId: { in: [...courseIds] } } },
    with: { editions: true },
  });

  const there = await tx.query.courses.findMany({
    columns: { id: true },
    where: {
      archivedAt: { isNull: true },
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

  await systemDb(tx, organizationId)
    .update(tables.teamsTrainings)
    .set({ state: "draft" })
    .where(matching.teamsTrainings({ id: { in: restored.map(({ id }) => id) }, state: "retired" }));
}

function findChangedEditions(
  tx: TransactionClient,
  { courseIds, organizationId }: { courseIds: string[]; organizationId: string },
) {
  return systemDb(tx, organizationId).query.teamsEditions.findMany({
    where: { courseId: { in: courseIds } },
    with: {
      training: {
        columns: { id: true },
        with: { editions: { ...EDITIONS_IN_ORDER, columns: { courseId: true }, limit: 1 } },
      },
    },
  });
}

type ChangedEdition = Awaited<ReturnType<typeof findChangedEditions>>[number];

type Change = { edition: ChangedEdition; lessonIds: readonly string[]; now: Date };

/** The others don't say the same anymore. Whoever is looking at this one now read what it said before. */
async function noteMainChange(tx: TransactionClient, { edition, lessonIds, now }: Change) {
  const { courseId, organizationId, trainingId } = edition;

  await changeBrief(tx, {
    change: (brief) => ({
      asOf: dateLessons(brief, { at: now, lessonIds }),
      owed: isGoing(brief, courseId) ? { ...brief.owed, check: now.toISOString() } : brief.owed,
    }),
    organizationId,
    trainingId,
  });

  await markBehind(tx, { at: now, lessonIds, organizationId, trainingId });
}

/**
 * What somebody corrects in another language is theirs. A newer version on its way would go over it, and what we
 * thought it lost is theirs to say. Whether it says what the first one says now is asked as before.
 */
async function noteOtherChange(tx: TransactionClient, { edition, ...changed }: Change) {
  const { courseId, organizationId, trainingId } = edition;

  const lessons = await tx.query.lessons.findMany({
    columns: { id: true, identityKey: true },
    where: { homeChapter: { homeCourseId: courseId }, id: { in: [...changed.lessonIds] } },
  });

  const lessonIds = lessons.map(
    ({ id, identityKey }) => readWaitedLessonId({ identityKey, organizationId }) ?? id,
  );

  await dropWaitingLessons(tx, { lessonIds: lessons.map(({ id }) => id), organizationId });

  await changeBrief(tx, {
    change: (brief) => ({ untold: forgetLost(brief, lessonIds) }),
    organizationId,
    trainingId,
  });
}

/** Whoever writes a lesson themselves read it. One with nothing in it yet isn't read by anybody. */
async function listTheirOwn(
  tx: TransactionClient,
  lessonIds: readonly string[],
): Promise<string[]> {
  const written = await tx.query.lessons.findMany({
    columns: { id: true },
    where: { contentStatus: "completed", id: { in: [...lessonIds] }, promptVersion: BY_HAND },
  });

  return written.map(({ id }) => id);
}

/** In the write that applies it: whatever an AI changed has to be read again. */
export async function noteCourseChange(
  tx: TransactionClient,
  { byHand, changes, deciderId, now, organizationId, units }: Changed,
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const lessonIds = idsOf(units, "lesson");
  await followArchive(tx, { changes, deciderId, now, organizationId });
  await reopenUntaughtPoints(tx, { lessonIds, organizationId });

  const courses = await tx.query.courses.findMany({
    columns: { id: true },
    where: {
      OR: [
        { id: { in: idsOf(units, "course") } },
        { homeChapters: { id: { in: idsOf(units, "chapter") } } },
        { homeChapters: { homeLessons: { id: { in: [...lessonIds] } } } },
      ],
      id: { notIn: listWholeCourses(changes) },
      organizationId,
    },
  });

  const editions = await findChangedEditions(tx, {
    courseIds: courses.map(({ id }) => id),
    organizationId,
  });

  await editions.reduce<Promise<void>>(async (earlier, edition) => {
    await earlier;
    const note = isMainLanguage(edition) ? noteMainChange : noteOtherChange;
    await note(tx, { edition, lessonIds, now });
  }, Promise.resolve());

  const theirs = byHand ? await listTheirOwn(tx, lessonIds) : [];

  await Promise.all(
    editions.map(({ id, readLessonIds }) =>
      db
        .update(tables.teamsEditions)
        .set({
          readLessonIds: byHand
            ? [...new Set([...readLessonIds, ...theirs])]
            : readLessonIds.filter((read) => !lessonIds.includes(read)),
        })
        .where(eq(tables.teamsEditions.id, id)),
    ),
  );
}
