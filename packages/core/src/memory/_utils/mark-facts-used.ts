import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";

/** Raw SQL, since the table's `$onUpdate` would move `updated_at` on every read. */
export async function markMemoryFactsUsed({
  client = db,
  ids,
  now,
  userId,
}: {
  client?: TransactionClient;
  ids: readonly string[];
  now: Date;
  userId: string;
}): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  await client.execute(sql`
    UPDATE memory_facts SET last_used_at = ${now}
    WHERE user_id = ${userId}::uuid AND id::text = ANY(${sql.param([...ids])}::text[])`);
}
