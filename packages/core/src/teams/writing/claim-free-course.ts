import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

type FreeCourse = { organizationId: string; trainingId: string };

/** Another language of a free course is another course to write, so only its first one is free. */
async function findFirstCourseId(
  tx: TransactionClient,
  { organizationId, trainingId }: FreeCourse,
): Promise<string | null> {
  const first = await systemDb(tx, organizationId).teamsEdition.findFirst({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { trainingId },
  });

  return first?.courseId ?? null;
}

/** The course a company's free one went to, so what failed in it can be written again. Null for any other. */
export async function findFreeCourseId(
  tx: TransactionClient,
  { organizationId, trainingId }: FreeCourse,
): Promise<string | null> {
  const count = await systemDb(tx, organizationId).teamsCompany.count({
    where: { freeTrainingId: trainingId },
  });

  return count > 0 ? findFirstCourseId(tx, { organizationId, trainingId }) : null;
}

/**
 * Takes the one course that's free, once for a company and once for each account that owns one, before any of
 * it is written. False when either had theirs. Asked again for the same course, it's still the free one.
 */
export async function claimFreeCourse(
  tx: TransactionClient,
  {
    courseId,
    organizationId,
    trainingId,
    userId,
  }: FreeCourse & { courseId: string; userId: string },
): Promise<boolean> {
  if ((await findFirstCourseId(tx, { organizationId, trainingId })) !== courseId) {
    return false;
  }

  // One account asking for two companies at once would break the unique key and with it the whole write.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;

  if (await findFreeCourseId(tx, { organizationId, trainingId })) {
    return true;
  }

  const elsewhere = await tx.teamsCompany.count({ where: { freeCourseById: userId } });

  if (elsewhere > 0) {
    return false;
  }

  const { count } = await systemDb(tx, organizationId).teamsCompany.updateMany({
    data: { freeCourseById: userId, freeTrainingId: trainingId },
    where: { freeCourseById: null },
  });

  return count > 0;
}
