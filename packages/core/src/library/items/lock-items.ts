import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";

/** Before a write to several questions: in id order, so two such writers wait instead of deadlocking. */
export async function lockItems(tx: TransactionClient, itemIds: readonly string[]): Promise<void> {
  await queryRows(
    sql`
    SELECT id FROM items WHERE id = ANY(${[...itemIds]}::uuid[]) ORDER BY id FOR NO KEY UPDATE
  `,
    {},
    tx,
  );
}
