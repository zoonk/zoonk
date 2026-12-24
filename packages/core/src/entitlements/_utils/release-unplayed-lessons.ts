import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";
import { getAllowanceCacheTag } from "../../cache/tags";

/** Retire the replay key with the claim. A later redraft must earn a fresh admission. */
export async function releaseUnplayedLessons(tx: TransactionClient, lessonId: string) {
  const released = await queryRows(
    sql`
    UPDATE usage_records AS usage
    SET released_at = NOW(), target_id = usage.id
    WHERE usage.kind = 'lesson_start' AND usage.target_id = ${lessonId}::uuid
      AND usage.released_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM learning_events AS event
        WHERE event.user_id = usage.user_id AND event.kind IN ('lesson','review')
          AND event.content_ids @> jsonb_build_object('lessonId', ${lessonId}::text)
      )
    RETURNING usage.user_id AS "userId"
  `,
    { userId: "pg/text@1" },
    tx,
  );

  return released.map(({ userId }) => getAllowanceCacheTag(userId));
}
