import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

const PURGE_AFTER_DAYS = 30;

export async function purgeMemoryFacts({ now = new Date() }: { now?: Date } = {}): Promise<{
  purged: number;
}> {
  const cutoff = new Date(now.getTime() - PURGE_AFTER_DAYS * MS_PER_DAY);

  const count =
    (
      await db
        .delete(tables.memoryFacts)
        .where(
          matching.memoryFacts({
            OR: [
              { deletedAt: { lt: cutoff }, status: { in: ["deleted", "superseded"] } },
              { expiresAt: { lt: cutoff } },
            ],
          }),
        )
    ).rowCount ?? 0;

  return { purged: count };
}
