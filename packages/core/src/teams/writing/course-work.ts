import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { systemDb } from "../access/system-db";
import { readDayStart } from "../money/_utils/read-day-start";
import {
  type Brief,
  TEST_WORK,
  changeBrief,
  dateLessons,
  isGoing,
  listGoing,
  readBrief,
} from "../trainings/brief";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { lockTraining } from "../trainings/lock-training";
import { type PointCourse } from "../trainings/points/read-points";
import { listWaitingLessons } from "./waiting-lessons";

type Course = { courseId: string; organizationId: string };

/** `by` is the ask, whose own run ends it. */
type Ask = Course & { by: string };

/** A look changes no lesson, and a question of its test teaches no rule. */
type AskKind = "lessons" | "look" | "test";

export type Look = keyof Brief["owed"];

function findEdition(tx: TransactionClient, { courseId, organizationId }: Course) {
  return systemDb(tx, organizationId).query.teamsEditions.findFirst({
    where: { courseId },
    with: {
      training: {
        columns: { brief: true, state: true },
        with: { editions: { ...EDITIONS_IN_ORDER, columns: { courseId: true } } },
      },
    },
  });
}

/** The first language it was made in. The others say it again. */
export function isMainLanguage({
  courseId,
  training,
}: {
  courseId: string;
  training: { editions: readonly { courseId: string }[] };
}): boolean {
  return training.editions[0]?.courseId === courseId;
}

/** Somebody took it off the company's list, so nothing more is written for it. */
export async function isPutAway(tx: TransactionClient, course: Course): Promise<boolean> {
  const edition = await findEdition(tx, course);
  return edition?.training.state === "retired";
}

/** Whoever asked, its money is set aside already. The caller holds the training's lock. */
export async function isAtWork(tx: TransactionClient, course: Course): Promise<boolean> {
  const edition = await findEdition(tx, course);
  return edition !== undefined && isGoing(readBrief(edition.training.brief), course.courseId);
}

/** Naming is on us, so this stands where a price would. */
export const MAX_NAMINGS_A_DAY = 30;

/**
 * Whether a company had us name as many courses today as it can without writing any lesson of them. Each ask is one,
 * another try of the same course included. The caller's write adds its own (`namings`), and asks of one company take
 * turns until then, so many at once can't pass it together.
 */
export async function hasNamedEnough(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<boolean> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const since = await readDayStart(tx, { now, organizationId });

  // Every ask changes its row, so the rest of the list has none from today.
  const trainings = await systemDb(tx, organizationId).query.teamsTrainings.findMany({
    columns: { brief: true },
    where: { updatedAt: { gte: since } },
    with: { editions: { columns: { courseId: true } } },
  });

  const written = await tx.query.lessons.findMany({
    columns: { id: true },
    where: {
      contentStatus: { in: ["running", "completed"] },
      homeChapter: {
        homeCourseId: {
          in: trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId)),
        },
      },
    },
    with: { homeChapter: { columns: { homeCourseId: true } } },
  });

  const begun = new Set(written.map(({ homeChapter }) => homeChapter?.homeCourseId));

  const asked = trainings
    .filter(({ editions }) => !editions.some(({ courseId }) => begun.has(courseId)))
    .flatMap(({ brief }) => readBrief(brief).namings)
    .filter((at) => Date.parse(at) >= since.getTime());

  return asked.length >= MAX_NAMINGS_A_DAY;
}

/** In the write that asks, so it shows from the press on. */
export async function openWork(
  tx: TransactionClient,
  {
    by,
    courseId,
    kind = "lessons",
    organizationId,
    pointIds = [],
  }: Ask & { kind?: AskKind; pointIds?: readonly string[] },
): Promise<void> {
  const edition = await findEdition(tx, { courseId, organizationId });

  if (!edition) {
    return;
  }

  const since = new Date().toISOString();
  // Another language is held to what the first one says.
  const changesLessons = kind === "lessons" && isMainLanguage(edition);

  await changeBrief(tx, {
    change: ({ going, owed }) => ({
      going: [
        ...going,
        { by, pointIds: [...pointIds], since, work: kind === "test" ? TEST_WORK : courseId },
      ],
      owed: changesLessons ? { ...owed, check: since } : owed,
    }),
    organizationId,
    trainingId: edition.trainingId,
  });
}

/**
 * As these lessons go to their writers. Their ask opens again after it waited for room, when nobody was told it would
 * come back, and another language's say what the first one says from now on.
 */
export async function startLessons(
  tx: TransactionClient,
  { lessonIds, ...ask }: Ask & { lessonIds: readonly string[] },
): Promise<void> {
  const edition = await findEdition(tx, ask);

  if (!edition) {
    return;
  }

  if (!readBrief(edition.training.brief).going.some(({ by }) => by === ask.by)) {
    await openWork(tx, ask);
  }

  if (!isMainLanguage(edition)) {
    await changeBrief(tx, {
      change: (brief) => ({ asOf: dateLessons(brief, { at: new Date(), lessonIds }) }),
      organizationId: ask.organizationId,
      trainingId: edition.trainingId,
    });
  }
}

async function endAsk(tx: TransactionClient, { by, courseId, organizationId }: Ask): Promise<void> {
  const edition = await findEdition(tx, { courseId, organizationId });

  if (edition) {
    await changeBrief(tx, {
      change: ({ going }) => ({ going: going.filter((ask) => ask.by !== by) }),
      organizationId,
      trainingId: edition.trainingId,
    });
  }
}

/** Internal workflow bridge, whichever way its run ended. */
export async function closeWork(ask: Ask): Promise<void> {
  await db.transaction((tx) => endAsk(tx, ask));
}

/** Its test teaches no rule, so nobody waits for that one. */
async function isWhole(
  tx: TransactionClient,
  { courseId, organizationId }: Course,
): Promise<boolean> {
  const course = await findTeachableCourse(tx, { courseId, organizationId });
  const lessons = course?.lessons.filter(({ isTest }) => !isTest) ?? [];

  const waiting = await listWaitingLessons(tx, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  return lessons.length > 0 && [...lessons, ...waiting].every(({ isWritten }) => isWritten);
}

/** Its lessons are looked at against its rules, so those are read first. */
function findOwed({ check, reading }: Brief["owed"]): Look | null {
  if (reading !== null) {
    return "reading";
  }

  return check === null ? null : "check";
}

/**
 * What a course has to be looked at for next, under its training's lock. Null while one of its lessons isn't there or
 * somebody other than `by` works on it.
 */
export async function findLook(
  tx: TransactionClient,
  { by = null, ...course }: PointCourse & { by?: string | null },
): Promise<Look | null> {
  const training = await lockTraining(tx, course);
  const brief = readBrief(training?.brief);
  const look = findOwed(brief.owed);

  const mayLook =
    look !== null &&
    training?.state !== "retired" &&
    listGoing(brief, course.courseId).every((ask) => ask.by === by);

  return mayLook && (await isWhole(tx, course)) ? look : null;
}

/**
 * Internal workflow bridge: the next thing an ask looks at its course for. With nothing left the ask ends in the same
 * write, so of all that work on a course the last one to end looks for every one of them.
 */
export async function takeLook(ask: PointCourse & { by: string }): Promise<Look | null> {
  return db.transaction(async (tx) => {
    const look = await findLook(tx, ask);

    if (look === null) {
      await endAsk(tx, ask);
    }

    return look;
  });
}
