import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../access/system-db";

/**
 * Takes the one course that's free, once for a company and once for each account that owns one, before any of
 * it is written. False when either had theirs.
 */
export async function claimFreeCourse(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<boolean> {
  // One account asking for two companies at once would break the unique key and with it the whole write.
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;

  const elsewhere = await tx.teamsCompany.count({ where: { freeCourseById: userId } });

  if (elsewhere > 0) {
    return false;
  }

  const { count } = await systemDb(tx, organizationId).teamsCompany.updateMany({
    data: { freeCourseById: userId },
    where: { freeCourseById: null },
  });

  return count > 0;
}
