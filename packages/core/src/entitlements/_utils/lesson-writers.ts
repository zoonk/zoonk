import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";

/** The first writing request can be committed before the run has an id for others to follow. */
export async function lockLessonWriters(
  transaction: TransactionClient,
  lessonIds: readonly string[],
  userId: string,
) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  await transaction.execute(
    sql`SELECT id FROM library_lessons WHERE id = ANY(${sql.param([...lessonIds])}::uuid[]) ORDER BY id FOR UPDATE`,
  );

  const rows = await transaction.query.usageRecords.findMany({
    columns: { targetId: true },
    where: {
      generated: true,
      kind: "lessonStart",
      releasedAt: { isNull: true },
      targetId: { in: [...lessonIds] },
      userId: { ne: userId },
    },
  });

  return new Set(rows.map((row) => row.targetId));
}
