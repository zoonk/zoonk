import "server-only";
import { type TransactionClient, and, queryRows, sql } from "@zoonk/db";

/** The first writing request can be committed before the run has an id for others to follow. */
export async function lockLessonWriters(
  transaction: TransactionClient,
  lessonIds: readonly string[],
  userId: string,
) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  await queryRows(
    sql`SELECT id FROM library_lessons WHERE id = ANY(${[...lessonIds]}::uuid[]) ORDER BY id FOR UPDATE`,
    {},
    transaction,
  );

  const rows = await transaction.orm.public.UsageRecord.where((row) =>
    and(
      row.generated.eq(true),
      row.kind.eq("lessonStart"),
      row.releasedAt.isNull(),
      row.targetId.in([...lessonIds]),
      row.userId.neq(userId),
    ),
  )
    .select("targetId")
    .all();

  return new Set(rows.map((row) => row.targetId));
}
