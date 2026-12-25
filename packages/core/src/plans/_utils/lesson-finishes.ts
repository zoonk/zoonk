import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";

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

  const { rows } = await tx.execute<{ endedAt: Date; lessonId: string }>(sql`
    SELECT e.content_ids->>'lessonId' AS "lessonId", MIN(e.ended_at) AS "endedAt"
    FROM learning_events AS e
    JOIN goals AS g ON g.user_id = e.user_id
    JOIN plans AS p ON p.goal_id = g.id
    WHERE p.id = ${planId}::uuid
      AND e.kind IN ('lesson', 'review')
      AND e.lesson_kind IS DISTINCT FROM ${CAPSULE_LEDGER_KIND}
      AND e.ended_at IS NOT NULL
      AND e.content_ids->>'lessonId' = ANY(${sql.param(lessonIds)}::text[])
    GROUP BY 1`);

  return new Map(rows.map((row) => [row.lessonId, row.endedAt]));
}
