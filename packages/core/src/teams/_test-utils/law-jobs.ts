import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { type TeamsJob, teamsJobSchema } from "../jobs";
import { findOurCompany } from "../our-company";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { openWrittenLaws } from "../required/open-written-laws";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { EDITIONS_IN_ORDER } from "../trainings/in-order";
import { holdNamedLessons } from "../writing/hold-named-lessons";
import { closeLaw, giveLaw, listWhoGivesLaw, planNextOfLaw } from "../writing/write-law";

export type LawJob = Extract<TeamsJob, { job: "writeLaw" }>;

/** Our course on a law with its outline alone, as every one of them starts. */
export async function outlineLaw(cardId: string): Promise<void> {
  await keepOurTrainings({ cards: [foundRow(findRequirement(cardId))] });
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

/** What was owed for a law's course, in the order it was asked for. */
export async function listLawJobs(cardId: string): Promise<LawJob[]> {
  const { id } = await readOurs(cardId);

  const owed = await db.query.followUps.findMany({
    orderBy: { id: "asc" },
    where: { kind: "teams" },
  });

  return owed
    .map(({ input }) => teamsJobSchema.parse(input))
    .flatMap((job) => (job.job === "writeLaw" && job.trainingId === id ? [job] : []));
}

export async function setLesson(
  id: string,
  state: Partial<typeof tables.lessons.$inferInsert>,
): Promise<void> {
  await db.update(tables.lessons).set(state).where(eq(tables.lessons.id, id));
}

/**
 * What the API's run does, with no model: each lesson it asks for is there at once, but the ones `fails` names by their
 * title.
 */
export async function runLaw(
  { courseIds, organizationId, requestId, trainingId }: LawJob,
  { fails = [] }: { fails?: readonly string[] } = {},
): Promise<void> {
  const giveAll = async () =>
    inTurn(await listWhoGivesLaw({ organizationId, trainingId }), (one) => giveLaw(one));

  const write = async (courseId: string) => {
    const { held } = await holdNamedLessons({
      courseId,
      isFirst: true,
      payer: { kind: "free", organizationId, trainingId },
      requestId,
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

  await inTurn(courseIds, async (courseId) => {
    const course = { courseId, organizationId, trainingId };

    if ((await planNextOfLaw(course)) === "lessons") {
      await write(courseId);
    }

    if ((await planNextOfLaw(course)) === "test") {
      await write(courseId);
    }

    await openWrittenLaws(organizationId);
    await giveAll();
  });

  await closeLaw({ by: requestId, courseIds, organizationId });
  await giveAll();
}
