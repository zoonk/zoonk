import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { giveWhatWaited } from "../giving/give-what-waited";
import { type Brief, changeBrief, readBrief } from "../trainings/brief";
import { planLawTest } from "../trainings/course-test";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { lockTraining } from "../trainings/lock-training";
import { type GivesLaw, listWhoGivesLaw } from "./settle-laws";

type OurCourse = { organizationId: string; trainingId: string };

export type LawToWrite = OurCourse & { courseId: string; requestId: string };

async function takeNext(tx: TransactionClient, ours: OurCourse): Promise<LawToWrite | null> {
  const training = await lockTraining(tx, ours);
  const { going } = readBrief(training?.brief);

  const [next] = (training?.editions ?? []).flatMap(({ courseId, readyAt }) =>
    readyAt === null ? (going.find(({ work }) => work === courseId) ?? []) : [],
  );

  if (!next) {
    return null;
  }

  const since = new Date().toISOString();

  await changeBrief(tx, {
    ...ours,
    change: (brief): Partial<Brief> => ({
      going: brief.going.map((ask) => (ask.work === next.work ? { ...ask, since } : ask)),
    }),
  });

  return { ...ours, courseId: next.work, requestId: next.by };
}

/**
 * Internal workflow bridge: the next language somebody wants, the one it's made in first. It may have waited long for
 * its turn, so it starts to count as somebody's work now. Null once there's none.
 */
export function takeNextOfLaw(ours: OurCourse): Promise<LawToWrite | null> {
  return db.transaction((tx) => takeNext(tx, ours));
}

/**
 * Internal workflow bridge. Its last questions are about what its lessons say, so the first language has them planned
 * once its lessons are there. Any other says again what's written already, and has them from the start.
 */
export async function planTestOfLaw({
  courseId,
  organizationId,
  trainingId,
}: LawToWrite): Promise<void> {
  await db.transaction(async (tx) => {
    const training = await lockTraining(tx, { organizationId, trainingId });
    const card = training?.cardId ? findRequirement(training.cardId) : null;
    const course = await findTeachableCourse(tx, { courseId, organizationId });
    const isSaidAgain = training?.editions[0]?.courseId !== courseId;
    const left = course?.lessons.filter(({ isWritten }) => !isWritten) ?? [];
    const asksNow = isSaidAgain || left.every(({ isTest }) => isTest);

    if (card && course && left.length > 0 && asksNow) {
      await planLawTest(tx, { card, course });
    }
  });
}

/** Internal workflow bridge. */
export async function listWhoWaitsForLaw({
  organizationId,
  trainingId,
}: OurCourse): Promise<GivesLaw[]> {
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { id: trainingId },
  });

  return listWhoGivesLaw(db, training?.cardId ?? null);
}

/** Internal workflow bridge. Run twice, it gives and writes once. */
export function giveLaw(company: GivesLaw): Promise<void> {
  return giveWhatWaited(company);
}

/** Internal workflow bridge, whichever way its run ended. */
export async function endGivingLaw({
  requestId,
  ...ours
}: OurCourse & { requestId: string }): Promise<void> {
  await db.transaction((tx) =>
    changeBrief(tx, {
      ...ours,
      change: ({ going }) => ({ going: going.filter(({ by }) => by !== requestId) }),
    }),
  );
}
