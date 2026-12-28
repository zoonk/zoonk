import { type TransactionClient, sql, tables } from "@zoonk/db";

export async function completeCertificates(
  tx: TransactionClient,
  rows: (typeof tables.certificates.$inferInsert)[],
) {
  const table = tables.certificates;

  await tx
    .insert(table)
    .values(rows)
    .onConflictDoUpdate({
      set: {
        code: sql`excluded.code`,
        completedAt: sql`excluded.completed_at`,
        completedOn: sql`excluded.completed_on`,
        details: sql`excluded.details`,
        goalId: sql`excluded.goal_id`,
        language: sql`excluded.language`,
        title: sql`excluded.title`,
      },
      setWhere: sql`${table.completedOn} is null`,
      target: [table.userId, table.kind, table.key],
    });
}
