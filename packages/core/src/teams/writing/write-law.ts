import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { findRequirement } from "../../requirements/requirements";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { giveWhatWaited } from "../giving/give-what-waited";
import { planLawTest } from "../trainings/course-test";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { lockTraining } from "../trainings/lock-training";
import { closeWork } from "./course-work";
import { TAKEN_AS_IT_IS } from "./law-courses";

export type LawCourseToWrite = { courseId: string; organizationId: string; trainingId: string };

/** `waits`: it's said from the first language, which isn't whole. */
export type LeftOfLaw = "lessons" | "nothing" | "test" | "waits";

async function planNext(
  tx: TransactionClient,
  { courseId, organizationId, trainingId }: LawCourseToWrite,
): Promise<LeftOfLaw> {
  const training = await lockTraining(tx, { organizationId, trainingId });
  const [first] = training?.editions ?? [];
  const card = training?.cardId ? findRequirement(training.cardId) : null;
  const course = await findTeachableCourse(tx, { courseId, organizationId });

  if (!first || !card || !course) {
    return "waits";
  }

  const isSaidAgain = first.courseId !== courseId;
  const unwritten = course.lessons.filter(({ isWritten }) => !isWritten);

  if (isSaidAgain && first.readyAt === null) {
    return "waits";
  }

  if (unwritten.length === 0) {
    return "nothing";
  }

  const hasLessonsLeft = unwritten.some(({ isTest }) => !isTest);

  // Its questions are about what its lessons say, which the first language has said already.
  if (isSaidAgain || !hasLessonsLeft) {
    await planLawTest(tx, { card, course });
  }

  return hasLessonsLeft ? "lessons" : "test";
}

/** Internal workflow bridge: what's next of a law's course, with its questions planned once its lessons are there. */
export function planNextOfLaw(course: LawCourseToWrite): Promise<LeftOfLaw> {
  return db.transaction((tx) => planNext(tx, course));
}

/** Internal workflow bridge, whichever way its run ended. */
export async function closeLaw({
  by,
  courseIds,
  organizationId,
}: {
  by: string;
  courseIds: readonly string[];
  organizationId: string;
}): Promise<void> {
  await inTurn(courseIds, (courseId) => closeWork({ by, courseId, organizationId }));
}

export type WaitsForLaw = { organizationId: string; trainingId: string };

/** Internal workflow bridge: every company that gives this course of ours, once one of its languages is whole. */
export async function listWhoGivesLaw({
  organizationId,
  trainingId,
}: Pick<LawCourseToWrite, "organizationId" | "trainingId">): Promise<WaitsForLaw[]> {
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { editions: { readyAt: { isNotNull: true } }, id: trainingId },
    with: { editions: EDITIONS_IN_ORDER },
  });

  const given = training?.cardId
    ? await everyCompanyDb(db).query.teamsTrainings.findMany({
        columns: { id: true, organizationId: true },
        orderBy: { id: "asc" },
        where: {
          ...TAKEN_AS_IT_IS,
          assignments: { kind: "training", stoppedAt: { isNull: true } },
          cardId: training.cardId,
          state: "ready",
        },
      })
    : [];

  return given.map(({ id, organizationId: companyId }) => ({
    organizationId: companyId,
    trainingId: id,
  }));
}

/** Internal workflow bridge. Run twice, it gives and writes once. */
export function giveLaw(waits: WaitsForLaw): Promise<void> {
  return giveWhatWaited(waits);
}
