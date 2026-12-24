import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb, systemDb } from "../access/system-db";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { readBrief } from "./brief";
import { type TeachableLesson, findTeachableCourse } from "./find-teachable-course";

export type WhatsLeft = {
  /** Its lessons aren't named yet, or nobody added one. */
  isEmpty: boolean;
  /** Some page of its documents wasn't read for rules, so nobody knows what the course leaves out. */
  isUnchecked: boolean;
  /** The practice that opens it was changed and hasn't passed its own test since, so nobody can have it. */
  isUntested: boolean;
  /** Things its documents say that it doesn't, and nobody settled. */
  openPoints: number;
  openQuestions: number;
  /** New versions of its lessons that wait for a yes. */
  waiting: number;
  /** Its lessons, and its practice, that nobody opened since they last changed. */
  unread: string[];
  unwritten: string[];
};

type Asked = { organizationId: string; trainingId: string };
type Training = NonNullable<Awaited<ReturnType<typeof findTraining>>>;

function findTraining(db: SystemDb, trainingId: string) {
  return db.teamsTraining.findFirst({
    include: {
      editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      situation: { select: { state: true } },
    },
    where: { id: trainingId },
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

/** What's between a course and somebody's yes, in its first language. Null when it isn't the company's. */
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
    await db.teamsPoint.count({ where: { state: "open", trainingId } }),
  ];

  const { documentIds, questions, readAt } = readBrief(training.brief);
  const lessons = course?.lessons ?? [];

  const waiting = await listWaitingLessons(tx, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  return {
    isEmpty: lessons.length === 0,
    isUnchecked: documentIds.length > 0 && readAt === null,
    isUntested: training.situation !== null && training.situation.state !== "ready",
    openPoints,
    openQuestions: questions.filter(({ answer }) => answer === null).length,
    // One of Zoonk's own was read by us. Whoever gives it says yes to what's in it.
    unread:
      edition && course?.isOwn
        ? listUnread({ edition, lessons, situationId: training.situationId })
        : [],
    unwritten: lessons.flatMap(({ id, isWritten }) => (isWritten ? [] : [id])),
    waiting: waiting.length,
  };
}

/** Why nobody can say yes to it yet, the first of these. */
export type NotYet =
  | "openPoints"
  | "openQuestions"
  | "unchecked"
  | "unread"
  | "untested"
  | "unwritten";

export function findNotYet(left: WhatsLeft): NotYet | null {
  const reasons = [
    (left.isEmpty || left.unwritten.length > 0) && "unwritten",
    left.isUnchecked && "unchecked",
    left.openPoints > 0 && "openPoints",
    left.openQuestions > 0 && "openQuestions",
    left.isUntested && "untested",
    left.unread.length > 0 && "unread",
  ] as const;

  return reasons.find((reason) => reason !== false) ?? null;
}

/**
 * Why a training can't be given now. Whatever gives one asks here inside its write, whoever asked for it: a person
 * at the company, its AI, a first month or a link. `notReady`: nobody said yes to it. `openPoints`: its documents
 * changed since and nobody settled what that means, or a new version of a lesson waits for a yes. `untested`: its
 * practice changed since and has to pass its own test again.
 */
export async function findGivingProblem(
  tx: TransactionClient,
  { organizationId, trainingId }: Asked,
): Promise<"notReady" | "openPoints" | "untested" | "unwritten" | null> {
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

  if (!left || left.isEmpty || left.unwritten.length > 0) {
    return "unwritten";
  }

  if (left.isUntested) {
    return "untested";
  }

  const isSettled =
    !left.isUnchecked && left.openPoints === 0 && left.openQuestions === 0 && left.waiting === 0;

  return isSettled ? null : "openPoints";
}
