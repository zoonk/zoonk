import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** Something a person may get wrong only so often in 24 hours, whoever they say they are. */
type Limited = {
  /** Instead of one. */
  days?: number;
  key: string;
  limit: number;
};

function countTries(tx: TransactionClient, key: string): Promise<number> {
  return tx.$count(
    tables.verifications,
    matching.verifications({ expiresAt: { gt: new Date() }, identifier: key }),
  );
}

/**
 * Takes one of the day's tries before anything is looked up, so many sent at once are still counted one by
 * one. Null when there's none left. Whoever was right gives theirs back with `returnTry`.
 */
export function takeTry({ days = 1, key, limit }: Limited): Promise<string | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`);

    if ((await countTries(tx, key)) >= limit) {
      return null;
    }

    const { id } = foundRow(
      await tx
        .insert(tables.verifications)
        .values({
          expiresAt: new Date(Date.now() + days * MS_PER_DAY),
          identifier: key,
          value: randomUUID(),
        })
        .returning({ id: tables.verifications.id }),
    );

    return id;
  });
}

export async function returnTry(id: string): Promise<void> {
  await db.delete(tables.verifications).where(eq(tables.verifications.id, id));
}
