import { type TransactionClient, sql, tables } from "@zoonk/db";
import { owePageNoticeIfPublic } from "../../people/publish/page-notice";

export async function completeCertificates(
  tx: TransactionClient,
  rows: (typeof tables.certificates.$inferInsert)[],
) {
  const table = tables.certificates;

  const completed = await tx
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
    })
    .returning({ id: table.id });

  // A skill they tested first can be on their public page already, which now says what they finished.
  const shown = await tx.query.profileSkills.findFirst({
    columns: { userId: true },
    where: { certificateId: { in: completed.map(({ id }) => id) }, isShown: true },
  });

  if (shown) {
    await owePageNoticeIfPublic(tx, shown);
  }
}
