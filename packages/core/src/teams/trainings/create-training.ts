import "server-only";
import { foundRow, tables, type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findTeachableCourse } from "./find-teachable-course";

type NewTraining = {
  cardId?: string;
  course: { chapterIds?: readonly string[]; id: string };
  keeperId?: string | null;
  organizationId: string;
  title: string;
};

type NewEdition = Pick<NewTraining, "course" | "organizationId"> & { trainingId: string };

type Created = { editionId: string; status: "created"; trainingId: string };

async function findCourse(
  tx: TransactionClient,
  { course, organizationId }: Pick<NewTraining, "course" | "organizationId">,
) {
  return findTeachableCourse(tx, {
    chapterIds: course.chapterIds,
    courseId: course.id,
    organizationId,
  });
}

/**
 * The only way something becomes givable: a draft that names a course, in the write that makes the course or
 * picks it. `notTeachable` is any course this company may not give. Nobody is given anything before
 * somebody's yes makes it ready.
 */
export async function createTraining(
  tx: TransactionClient,
  { cardId, course, keeperId, organizationId, title }: NewTraining,
): Promise<Created | { status: "notTeachable" }> {
  const found = await findCourse(tx, { course, organizationId });

  if (!found) {
    return { status: "notTeachable" };
  }

  const db = systemDb(tx, organizationId);

  const training = foundRow(
    await db.insert(tables.teamsTrainings).values({ cardId, keeperId, title }).returning(),
  );

  const edition = foundRow(
    await db
      .insert(tables.teamsEditions)
      .values({
        chapterIds: [...(course.chapterIds ?? [])],
        courseId: found.id,
        language: found.language,
        trainingId: training.id,
      })
      .returning(),
  );

  return { editionId: edition.id, status: "created", trainingId: training.id };
}

export async function addEdition(
  tx: TransactionClient,
  { course, organizationId, trainingId }: NewEdition,
): Promise<Created | { status: "languageTaken" | "notFound" | "notTeachable" }> {
  const db = systemDb(tx, organizationId);

  const [found, training] = [
    await findCourse(tx, { course, organizationId }),
    await db.query.teamsTrainings.findFirst({
      columns: { id: true },
      where: { cardId: { isNull: true }, id: trainingId, state: { ne: "retired" } },
    }),
  ];

  if (!training) {
    return { status: "notFound" };
  }

  if (!found) {
    return { status: "notTeachable" };
  }

  const [edition] = await db
    .insert(tables.teamsEditions)
    .values([
      {
        chapterIds: [...(course.chapterIds ?? [])],
        courseId: found.id,
        language: found.language,
        trainingId,
      },
    ])
    .onConflictDoNothing()
    .returning();

  return edition
    ? { editionId: edition.id, status: "created", trainingId }
    : { status: "languageTaken" };
}
