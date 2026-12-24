import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";

export async function findLessonFinishes({
  lessonIds,
  planId,
  tx,
}: {
  lessonIds: readonly string[];
  planId: string;
  tx: TransactionClient;
}): Promise<Map<string, Date>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const rows = await queryRows(
    sql`
    SELECT e.content_ids->>'lessonId' AS "lessonId", MIN(e.ended_at) AS "endedAt"
    FROM learning_events AS e
    JOIN goals AS g ON g.user_id = e.user_id
    JOIN plans AS p ON p.goal_id = g.id
    WHERE p.id = ${planId}::uuid
      AND e.kind IN ('lesson', 'review')
      AND e.ended_at IS NOT NULL
      AND e.content_ids->>'lessonId' = ANY(${lessonIds}::text[])
    GROUP BY 1`,
    { endedAt: "pg/timestamp-date@1", lessonId: "pg/text@1" },
    tx,
  );

  return new Map(rows.map((row) => [row.lessonId, row.endedAt]));
}
