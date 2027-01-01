import "server-only";
import { type Lesson, type TransactionClient, asc, db as database, eq, tables } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type Brief, readBrief } from "../trainings/brief";
import {
  type TeachableCourse,
  type TeachableLesson,
  findTeachableCourse,
} from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { lockTraining } from "../trainings/lock-training";
import { type PointCourse } from "../trainings/points/read-points";
import {
  type WaitingLesson,
  listWaitingLessons,
  readWaitedLessonId,
} from "../writing/waiting-lessons";
import { readAsOf, readChangedAt } from "./lesson-dates";

/** A course in another language, beside the one it says again. */
export type LanguagePair = Pick<Brief, "asOf" | "untold"> & {
  first: TeachableCourse;
  /** People have it. A new one is theirs once all of it is there. */
  isGiven: boolean;
  organizationId: string;
  other: TeachableCourse;
};

export async function findLanguagePair(
  db: TransactionClient,
  { courseId, organizationId, trainingId }: PointCourse,
): Promise<LanguagePair | null> {
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { id: trainingId },
    with: { editions: EDITIONS_IN_ORDER },
  });

  const [main, ...others] = training?.editions ?? [];
  const edition = others.find((one) => one.courseId === courseId);

  if (!training || !main || !edition) {
    return null;
  }

  const [first, other] = [
    await findTeachableCourse(db, { courseId: main.courseId, organizationId }),
    await findTeachableCourse(db, { courseId, organizationId }),
  ];

  const { asOf, untold } = readBrief(training.brief);

  return first && other
    ? { asOf, first, isGiven: edition.readyAt !== null, organizationId, other, untold }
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

/** One of its lessons, beside the one it says again. */
export type SaidLesson = {
  firstId: string;
  id: string;
  isToWrite: boolean;
  /** It may not say what the first one says, and only somebody who speaks it can tell. */
  isUnsure: boolean;
  isWritten: boolean;
  /** The rules it lost on the way, by their keys. */
  lost: readonly string[];
  /** A new one, which people get once it says everything. */
  version: WaitingLesson | null;
};

export async function listSaidLessons(
  db: TransactionClient,
  pair: LanguagePair,
): Promise<SaidLesson[]> {
  const { asOf, organizationId, untold } = pair;
  const [first, other] = [listTaught(pair.first), listTaught(pair.other)];
  const lessonIds = other.map(({ id }) => id);
  const waiting = await listWaitingLessons(db, { lessonIds, organizationId });
  const versions = new Map(waiting.map((version) => [version.lessonId, version]));
  const changedAt = await readChangedAt(db, { asOf, lessonIds: first.map(({ id }) => id) });

  const saidAt = await readAsOf(db, {
    asOf,
    lessonIds: [...lessonIds, ...waiting.map(({ id }) => id)],
  });

  const isRenamed = needsNaming(pair);

  return other.map(({ id, isWritten }, place) => {
    const firstId = first[place]?.id ?? "";
    const since = changedAt.get(firstId);
    const isBefore = (said: string) => since !== undefined && (saidAt.get(said) ?? since) < since;
    const isOld = isRenamed || isBefore(id);
    const version = versions.get(id) ?? null;
    const lost = untold[id] ?? [];

    const isSaid = version ? version.isWritten && !isBefore(version.id) : isWritten && !isOld;

    return {
      firstId,
      id,
      isToWrite: !isSaid || lost.length > 0,
      isUnsure: isOld || version !== null || lost.length > 0,
      isWritten,
      lost,
      version,
    };
  });
}

/** Every lesson is written, its test's questions and every new version too. */
export function isWhole(pair: LanguagePair, said: readonly SaidLesson[]): boolean {
  const { other } = pair;

  return (
    !lacksTest(pair) &&
    other.lessons.length > 0 &&
    other.lessons.every(({ isWritten }) => isWritten) &&
    said.every(({ version }) => version?.isWritten !== false)
  );
}

/**
 * How it stands beside the first one, and how many lessons bringing it up to date writes: all of them once the first
 * one got or lost one.
 */
export async function readLanguageGap(
  db: TransactionClient,
  course: PointCourse,
): Promise<{ isBehind: boolean; isWhole: boolean; lessons: SaidLesson[]; toWrite: number }> {
  const pair = await findLanguagePair(db, course);

  if (!pair) {
    return { isBehind: false, isWhole: true, lessons: [], toWrite: 0 };
  }

  const lessons = await listSaidLessons(db, pair);
  const isTestMissing = lacksTest(pair);

  const tests =
    isTestMissing || pair.other.lessons.some(({ isTest, isWritten }) => isTest && !isWritten);

  return {
    isBehind: needsNaming(pair) || isTestMissing || lessons.some(({ isUnsure }) => isUnsure),
    isWhole: isWhole(pair, lessons),
    lessons,
    toWrite: needsNaming(pair)
      ? pair.first.lessons.length
      : lessons.filter(({ isToWrite }) => isToWrite).length + (tests ? 1 : 0),
  };
}

/** The first language's lesson behind any lesson of a course: its new version, or the same one in another language. */
export async function findFirstLessonId(
  db: TransactionClient,
  {
    lessonId,
    organizationId,
    trainingId,
  }: { lessonId: string; organizationId: string; trainingId: string },
): Promise<string> {
  const lesson = await db.query.lessons.findFirst({
    columns: { identityKey: true },
    where: { id: lessonId, organizationId },
    with: { homeChapter: { columns: { homeCourseId: true } } },
  });

  const courseId = lesson?.homeChapter?.homeCourseId;

  if (!courseId) {
    return lessonId;
  }

  const id = readWaitedLessonId({ ...lesson, organizationId }) ?? lessonId;
  const pair = await findLanguagePair(db, { courseId, organizationId, trainingId });
  const said = pair ? await listSaidLessons(db, pair) : [];
  return said.find((one) => one.id === id)?.firstId || id;
}

/** The first language says something else in these lessons now, so nobody read whether the others still say it. */
export async function markBehind(
  tx: TransactionClient,
  {
    at,
    lessonIds,
    organizationId,
    trainingId,
  }: { at: Date; lessonIds: readonly string[]; organizationId: string; trainingId: string },
): Promise<void> {
  const training = await lockTraining(tx, { organizationId, trainingId });
  const [, ...others] = training?.editions ?? [];

  await others.reduce<Promise<void>>(async (earlier, { courseId, id, readLessonIds }) => {
    await earlier;
    const pair = await findLanguagePair(tx, { courseId, organizationId, trainingId });
    const said = pair ? await listSaidLessons(tx, pair) : [];

    const theirs = new Set(
      said
        .filter(({ firstId }) => lessonIds.includes(firstId))
        .flatMap((lesson) => [lesson.id, lesson.version?.id]),
    );

    await systemDb(tx, organizationId)
      .update(tables.teamsEditions)
      .set({ behindSince: at, readLessonIds: readLessonIds.filter((read) => !theirs.has(read)) })
      .where(eq(tables.teamsEditions.id, id));
  }, Promise.resolve());
}

export type TeamLesson = Pick<Lesson, "id" | "identityKey" | "organizationId" | "ownerId"> & {
  homeChapter: { homeCourse: { id: string } | null } | null;
};

/** The lesson of the first language this one says again, and the rules it lost the last time it did. */
export async function findTwin({
  homeChapter,
  id: writtenId,
  identityKey,
  organizationId,
  ownerId,
}: TeamLesson): Promise<{ id: string; lost: string[]; title: string } | null> {
  const courseId = homeChapter?.homeCourse?.id;

  if (!organizationId || ownerId || !courseId) {
    return null;
  }

  const id = readWaitedLessonId({ identityKey, organizationId }) ?? writtenId;
  const client = systemDb(database, organizationId);
  const edition = await client.query.teamsEditions.findFirst({ where: { courseId } });
  const trainingId = edition?.trainingId;

  const pair = trainingId
    ? await findLanguagePair(database, { courseId, organizationId, trainingId })
    : null;

  const place = pair?.other.lessons.findIndex((lesson) => lesson.id === id) ?? -1;
  const twin = pair?.first.lessons[place];

  if (!trainingId || !pair || !twin) {
    return null;
  }

  const lost = await client.query.teamsPoints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { key: { in: pair.untold[id] ?? [] }, trainingId },
  });

  return { id: twin.id, lost: lost.map(({ words }) => words), title: twin.title };
}

/** Whether a company's lesson says another one again, in another language of its course. */
export async function isSaidAgain(
  tx: TransactionClient,
  { lessonId, organizationId }: { lessonId: string; organizationId: string },
): Promise<boolean> {
  const lesson = await tx.query.lessons.findFirst({
    columns: {},
    where: { id: lessonId },
    with: { homeChapter: { columns: { homeCourseId: true } } },
  });

  const courseId = lesson?.homeChapter?.homeCourseId;

  if (!courseId) {
    return false;
  }

  const edition = await systemDb(tx, organizationId).query.teamsEditions.findFirst({
    where: { courseId },
    with: { training: { columns: {}, with: { editions: EDITIONS_IN_ORDER } } },
  });

  return edition !== undefined && edition.training.editions[0]?.id !== edition.id;
}
