import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type Brief, readBrief } from "../trainings/brief";
import {
  type TeachableCourse,
  type TeachableLesson,
  findTeachableCourse,
} from "../trainings/find-teachable-course";
import { type PointCourse } from "../trainings/points/read-points";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { findStaleLessons, readAsOf } from "./find-stale-lessons";

/** A course in another language, beside the one it says again. */
export type LanguagePair = Pick<Brief, "asOf"> & {
  first: TeachableCourse;
  organizationId: string;
  other: TeachableCourse;
  /** The rules it lost on the way, by their keys, the last time anybody looked. */
  untold: readonly string[];
};

export async function findLanguagePair(
  db: TransactionClient,
  { courseId, organizationId, trainingId }: PointCourse,
): Promise<LanguagePair | null> {
  const training = await systemDb(db, organizationId).teamsTraining.findFirst({
    include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    where: { id: trainingId },
  });

  const firstId = training?.editions[0]?.courseId;

  if (!firstId || firstId === courseId) {
    return null;
  }

  const [first, other] = [
    await findTeachableCourse(db, { courseId: firstId, organizationId }),
    await findTeachableCourse(db, { courseId, organizationId }),
  ];

  const { asOf, untold } = readBrief(training.brief);

  return first && other
    ? { asOf, first, organizationId, other, untold: untold[other.language] ?? [] }
    : null;
}

/** Its questions are planned by code in each language, so nobody translates them. */
export function listTaught({ lessons }: TeachableCourse): TeachableLesson[] {
  return lessons.filter(({ isTest }) => !isTest);
}

/** One nobody named yet, or whose first language got or lost a lesson since. */
export function needsNaming({ first, other }: Pick<LanguagePair, "first" | "other">): boolean {
  return listTaught(first).length !== listTaught(other).length;
}

export function lacksTest({ first, other }: Pick<LanguagePair, "first" | "other">): boolean {
  return first.lessons.some(({ isTest }) => isTest) && !other.lessons.some(({ isTest }) => isTest);
}

function listStale(db: TransactionClient, { asOf, first, other }: LanguagePair) {
  return findStaleLessons(db, { asOf, first: listTaught(first), other: listTaught(other) });
}

/** Those a new version has to be written of. One that's written already and still says it only waits. */
export async function listToWriteAgain(
  db: TransactionClient,
  pair: LanguagePair,
): Promise<string[]> {
  const { asOf, organizationId } = pair;
  const stale = await listStale(db, pair);
  const lessonIds = stale.map(({ id }) => id);
  const waiting = await listWaitingLessons(db, { lessonIds, organizationId });
  const written = waiting.filter(({ isWritten }) => isWritten);
  const saidAt = await readAsOf(db, { asOf, lessonIds: written.map(({ id }) => id) });
  const newest = new Map(written.map(({ id, lessonId }) => [lessonId, saidAt.get(id)]));

  return stale.flatMap(({ id, since }) => {
    const said = newest.get(id);
    return said && said >= since ? [] : [id];
  });
}

/**
 * Whether it says something older than the first one, and how many lessons bringing it up to date writes: all of them
 * once the first one got or lost one.
 */
export async function readLanguageGap(
  db: TransactionClient,
  course: PointCourse,
): Promise<{ isBehind: boolean; toWrite: number }> {
  const pair = await findLanguagePair(db, course);

  if (!pair) {
    return { isBehind: false, toWrite: 0 };
  }

  if (needsNaming(pair)) {
    return { isBehind: true, toWrite: pair.first.lessons.length };
  }

  const [stale, again] = [await listStale(db, pair), await listToWriteAgain(db, pair)];
  const unwritten = pair.other.lessons.filter(({ isWritten }) => !isWritten);
  const tests = lacksTest(pair) ? 1 : 0;

  return {
    isBehind: stale.length > 0 || tests > 0,
    toWrite: unwritten.length + again.length + tests,
  };
}
