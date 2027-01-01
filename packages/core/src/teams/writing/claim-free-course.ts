import "server-only";
import { type TransactionClient, asc, eq, sql, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";

/** A free course's first lessons, and what's written again in it. */
export const MAX_FREE_LESSONS = 12;

type FreeCourse = { organizationId: string; trainingId: string };

/** Another language of a free course is another course to write, so only its first one is free. */
async function findFirstCourseId(
  tx: TransactionClient,
  { organizationId, trainingId }: FreeCourse,
): Promise<string | null> {
  const first = await systemDb(tx, organizationId).query.teamsEditions.findFirst({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { trainingId },
  });

  return first?.courseId ?? null;
}

/** So what failed in it can be written again. Null for any other course. */
export async function findFreeCourseId(
  tx: TransactionClient,
  { organizationId, trainingId }: FreeCourse,
): Promise<string | null> {
  const count = await systemDb(tx, organizationId).$count(
    tables.teamsCompanies,
    eq(tables.teamsCompanies.freeTrainingId, trainingId),
  );

  return count > 0 ? findFirstCourseId(tx, { organizationId, trainingId }) : null;
}

/**
 * Once for a company and once for each account that owns one, before any of it is written. False when either
 * had theirs. Asked again for the same course, it's still the free one.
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
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`);

  if (await findFreeCourseId(tx, { organizationId, trainingId })) {
    return true;
  }

  const elsewhere = await tx.$count(
    tables.teamsCompanies,
    eq(tables.teamsCompanies.freeCourseById, userId),
  );

  if (elsewhere > 0) {
    return false;
  }

  const count =
    (
      await systemDb(tx, organizationId)
        .update(tables.teamsCompanies)
        .set({ freeCourseById: userId, freeTrainingId: trainingId })
        .where(matching.teamsCompanies({ freeCourseById: { isNull: true } }))
    ).rowCount ?? 0;

  return count > 0;
}
