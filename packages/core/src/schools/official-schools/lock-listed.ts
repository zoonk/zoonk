import "server-only";
import { type TransactionClient, asc, sql } from "@zoonk/db";

/**
 * Each line with the schools opened from it, the confirmed one first and then the oldest. The lines are held in one
 * order until the transaction ends, so whoever opens the same school at the same moment waits here.
 */
export async function lockListed(tx: TransactionClient, ids: readonly string[]) {
  await tx.execute(
    sql`SELECT 1 FROM official_schools WHERE id = ANY (${sql.param([...ids])}::uuid[]) ORDER BY id FOR UPDATE`,
  );

  return tx.query.officialSchools.findMany({
    orderBy: { id: "asc" },
    where: { id: { in: [...ids] } },
    with: {
      schools: {
        columns: { id: true, name: true, parentId: true },
        // PostgreSQL puts the ones with no date last.
        orderBy: (row) => [asc(row.confirmedAt), asc(row.createdAt)],
        with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
      },
    },
  });
}
