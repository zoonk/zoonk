import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb, systemDb } from "../access/system-db";
import { isLawPoint } from "../required/_utils/law-lessons";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { isUnchecked, readBrief } from "./brief";
import {
  type TeachableLesson,
  findTeachableCourse,
  listFirstLessons,
} from "./find-teachable-course";
import { EDITIONS_IN_ORDER } from "./in-order";

export type WhatsLeft = {
  /** Whoever gets one of Zoonk's courses begins before its last lesson is written. */
  isCatalog: boolean;
  isEmpty: boolean;
  /** Every open point is what a law asks, and none is the company's own. */
  isLaw: boolean;
  isUnchecked: boolean;
  isUntested: boolean;
  openPoints: number;
  openQuestions: number;
  waiting: number;
  unread: string[];
  unwritten: string[];
  /** Of those that wait, the new versions that aren't written. */
  waitingToWrite: number;
};

type Asked = { organizationId: string; trainingId: string };
type Training = NonNullable<Awaited<ReturnType<typeof findTraining>>>;

function findTraining(db: SystemDb, trainingId: string) {
  return db.query.teamsTrainings.findFirst({
    where: { id: trainingId },
    with: { editions: EDITIONS_IN_ORDER, situation: { columns: { state: true } } },
  });
}

function listUnread({
  edition: { readLessonIds },
  lessons,
  situationId,
}: {
  edition: Training["editions"][number];
  lessons: readonly TeachableLesson[];
  situationId: string | null;
}): string[] {
  const read = new Set(readLessonIds);
  const asked = [...lessons.map(({ id }) => id), ...(situationId ? [situationId] : [])];
  return asked.filter((id) => !read.has(id));
}

export async function findWhatsLeft(
  tx: TransactionClient,
  { organizationId, trainingId }: Asked,
): Promise<WhatsLeft | null> {
  const db = systemDb(tx, organizationId);
  const training = await findTraining(db, trainingId);
  const [edition] = training?.editions ?? [];

  if (!training) {
    return null;
  }

  const [course, openPoints] = [
    edition ? await findTeachableCourse(tx, { ...edition, organizationId }) : null,
    await db.query.teamsPoints.findMany({
      columns: { key: true },
      where: { state: "open", trainingId },
    }),
  ];

  const brief = readBrief(training.brief);
  const lessons = course?.lessons ?? [];

  const waiting = await listWaitingLessons(tx, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  return {
    isCatalog: course?.isCatalog ?? false,
    isEmpty: lessons.length === 0,
    isLaw: openPoints.length > 0 && openPoints.every((point) => isLawPoint(point)),
    isUnchecked: edition !== undefined && isUnchecked(brief, edition.courseId),
    isUntested: training.situation !== null && training.situation.state !== "ready",
    openPoints: openPoints.length,
    openQuestions: brief.questions.filter(({ answer }) => answer === null).length,
    // One of Zoonk's own was read by us. Whoever gives it says yes to what's in it.
    unread:
      edition && course?.isOwn
        ? listUnread({ edition, lessons, situationId: training.situationId })
        : [],
    // The others are written as people get to them, and whoever runs training isn't told which are.
    unwritten: (course?.isCatalog ? listFirstLessons(course) : lessons).flatMap(
      ({ id, isWritten }) => (isWritten ? [] : [id]),
    ),
    waiting: waiting.length,
    waitingToWrite: waiting.filter(({ isWritten }) => !isWritten).length,
  };
}

/** People get it once its first lessons are written, so it can be given before. */
export async function isCatalogCourse(tx: TransactionClient, asked: Asked): Promise<boolean> {
  const left = await findWhatsLeft(tx, asked);
  return left?.isCatalog === true;
}

export type NotYet =
  | "openPoints"
  | "openQuestions"
  | "unchecked"
  | "unread"
  | "notTested"
  | "unwritten";

export function findNotYet(left: WhatsLeft): NotYet | null {
  const reasons = [
    (left.isEmpty || left.unwritten.length > 0) && "unwritten",
    left.isUnchecked && "unchecked",
    left.openPoints > 0 && "openPoints",
    left.openQuestions > 0 && "openQuestions",
    left.isUntested && "notTested",
    left.unread.length > 0 && "unread",
  ] as const;

  return reasons.find((reason) => reason !== false) ?? null;
}

/**
 * Whatever gives a training asks here inside its write, whoever asked for it: a person at the company, its
 * AI, a first month or a link. `notReady`: nobody said yes to it. `openPoints`: its documents changed since
 * and nobody settled what that means, or a new version of a lesson waits for a yes.
 */
export async function findGivingProblem(
  tx: TransactionClient,
  { organizationId, trainingId }: Asked,
): Promise<"notReady" | "openPoints" | "unwritten" | null> {
  const db = systemDb(tx, organizationId);
  const training = await findTraining(db, trainingId);

  if (training?.state !== "ready") {
    return "notReady";
  }

  // Ours answer for a law's course the company took as it is, and a document to sign is its words.
  if ((training.cardId || training.policyHash) && training.editions.length === 0) {
    return null;
  }

  const left = await findWhatsLeft(tx, { organizationId, trainingId });

  if (!left || left.isEmpty || (left.unwritten.length > 0 && !left.isCatalog)) {
    return "unwritten";
  }

  const isSettled =
    !left.isUnchecked && left.openPoints === 0 && left.openQuestions === 0 && left.waiting === 0;

  return isSettled ? null : "openPoints";
}
