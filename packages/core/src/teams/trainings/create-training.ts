import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findTeachableCourse } from "./find-teachable-course";

type NewTraining = {
  cardId?: string;
  course: { chapterIds?: readonly string[]; id: string };
  /** Who keeps it right. */
  keeperId?: string | null;
  organizationId: string;
  situationId?: string | null;
  title: string;
};

type NewEdition = Pick<NewTraining, "course" | "organizationId"> & {
  /** The training this course says in another language. */
  trainingId: string;
};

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
  { cardId, course, keeperId, organizationId, situationId, title }: NewTraining,
): Promise<Created | { status: "notTeachable" }> {
  const found = await findCourse(tx, { course, organizationId });

  if (!found) {
    return { status: "notTeachable" };
  }

  const db = systemDb(tx, organizationId);

  const training = await db.teamsTraining.create({
    data: { cardId, keeperId, situationId, title },
  });

  const edition = await db.teamsEdition.create({
    data: {
      chapterIds: [...(course.chapterIds ?? [])],
      courseId: found.id,
      language: found.language,
      trainingId: training.id,
    },
  });

  return { editionId: edition.id, status: "created", trainingId: training.id };
}

/** The same training in one more language, so its dates, its people and its proof stay one. */
export async function addEdition(
  tx: TransactionClient,
  { course, organizationId, trainingId }: NewEdition,
): Promise<Created | { status: "languageTaken" | "notFound" | "notTeachable" }> {
  const db = systemDb(tx, organizationId);

  const [found, training] = [
    await findCourse(tx, { course, organizationId }),
    await db.teamsTraining.findFirst({
      select: { id: true },
      where: { cardId: null, id: trainingId, state: { not: "retired" } },
    }),
  ];

  if (!training) {
    return { status: "notFound" };
  }

  if (!found) {
    return { status: "notTeachable" };
  }

  const [edition] = await db.teamsEdition.createManyAndReturn({
    data: [
      {
        chapterIds: [...(course.chapterIds ?? [])],
        courseId: found.id,
        language: found.language,
        trainingId,
      },
    ],
    skipDuplicates: true,
  });

  return edition
    ? { editionId: edition.id, status: "created", trainingId }
    : { status: "languageTaken" };
}
