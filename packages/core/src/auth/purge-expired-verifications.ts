import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** Retain expired codes so returning learners hear that their code expired rather than that it is wrong. */
const EXPIRED_VERIFICATION_RETENTION_DAYS = 1;

export async function purgeExpiredVerifications(): Promise<{ purged: number }> {
  const cutoff = new Date(Date.now() - EXPIRED_VERIFICATION_RETENTION_DAYS * MS_PER_DAY);

  const count =
    (
      await db
        .delete(tables.verifications)
        .where(matching.verifications({ expiresAt: { lt: cutoff } }))
    ).rowCount ?? 0;

  return { purged: count };
}
