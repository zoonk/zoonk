import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { type TeamsJob, teamsJobSchema } from "../jobs";
import { findOurCompany } from "../our-company";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { holdNamedLessons } from "../writing/hold-named-lessons";
import { settleWritten } from "../writing/settle-laws";
import {
  endGivingLaw,
  giveLaw,
  listWhoWaitsForLaw,
  planTestOfLaw,
  takeNextOfLaw,
} from "../writing/write-law";

type LawJob = Extract<TeamsJob, { job: "writeLaw" }>;

/** Our course on a law with its outline alone, as every one of them starts. */
export async function outlineLaw(cardId: string): Promise<void> {
  await keepOurTrainings({ cards: [foundRow(findRequirement(cardId))] });
  const { courses } = await readOurs(cardId);

  if (courses.some(({ isReady }) => isReady)) {
    throw new Error(`Another test wrote ${cardId}. Pick a law whose course no other test writes.`);
  }
}

export async function readOurs(cardId: string) {
  const organizationId = foundRow(await findOurCompany());

  const training = foundRow(
    await systemDb(db, organizationId).query.teamsTrainings.findFirst({
      where: { cardId },
      with: { editions: EDITIONS_IN_ORDER },
    }),
  );

  const courses = await Promise.all(
    training.editions.map(async ({ courseId, language, readyAt }) => {
      const { lessons } = foundRow(await findTeachableCourse(db, { courseId, organizationId }));
      return { courseId, isReady: readyAt !== null, language, lessons };
    }),
  );

  return { ...training, courses };
}

async function listJobs<Job extends TeamsJob["job"]>(cardId: string, kind: Job) {
  const { id } = await readOurs(cardId);

  const owed = await db.query.followUps.findMany({
    orderBy: { id: "asc" },
    where: { kind: "teams" },
  });

  return owed
    .map(({ input }) => teamsJobSchema.parse(input))
    .filter((job): job is Extract<TeamsJob, { job: Job }> => job.job === kind)
    .filter((job) => "trainingId" in job && job.trainingId === id);
}

/** What was owed for a law's course, in the order it was asked for. Whoever asks twice owes it once. */
export function listLawJobs(cardId: string): Promise<LawJob[]> {
  return listJobs(cardId, "writeLaw");
}

export async function setLesson(
  id: string,
  state: Partial<typeof tables.lessons.$inferInsert>,
): Promise<void> {
  await db.update(tables.lessons).set(state).where(eq(tables.lessons.id, id));
}

/** Each time one of its languages came or failed, for whoever waited for it. */
export function listLawGivings(cardId: string) {
  return listJobs(cardId, "giveLaw");
}

/** What the API's run does with everything that's owed to whoever waited for it. */
export async function giveOwedLaw(cardId: string): Promise<void> {
  await inTurn(await listLawGivings(cardId), async (job) => {
    await inTurn(await listWhoWaitsForLaw(job), (company) => giveLaw(company));
    await endGivingLaw(job);
  });
}

/**
 * What the API's run does, with no model: each lesson it asks for is there at once, but the ones `fails` names by their
 * title. `whenOpen` sees each language as it came, before the next one.
 */
export async function runLaw(
  job: LawJob,
  { fails = [], whenOpen }: { fails?: readonly string[]; whenOpen?: () => Promise<void> } = {},
): Promise<void> {
  const next = await takeNextOfLaw(job);

  if (!next) {
    return;
  }

  const write = async (isFirst: boolean) => {
    await planTestOfLaw(next);

    const { held } = await holdNamedLessons({
      courseId: next.courseId,
      isFirst,
      payer: { kind: "free", organizationId: next.organizationId, trainingId: next.trainingId },
      requestId: next.requestId,
    });

    const ids = held.map(({ lessonId }) => lessonId);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ id: { in: ids }, title: { notIn: [...fails] } }));

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed", setAsideAt: new Date() })
      .where(matching.lessons({ id: { in: ids }, title: { in: [...fails] } }));
  };

  await write(true);
  await write(false);
  await settleWritten(next.requestId);

  const training = await systemDb(db, job.organizationId).query.teamsTrainings.findFirst({
    where: { id: job.trainingId },
  });

  await giveOwedLaw(training?.cardId ?? "");
  await whenOpen?.();
  await runLaw(job, { fails, whenOpen });
}
