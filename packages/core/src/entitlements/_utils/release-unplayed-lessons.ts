import "server-only";
import { type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { getAllowanceCacheTag } from "../../cache/tags";

/** Retire the replay key with the claim. A later redraft must earn a fresh admission. */
export async function releaseUnplayedLessons(tx: TransactionClient, lessonId: string) {
  const released = (
    await tx.execute<{ userId: string }>(sql`
    UPDATE usage_records AS usage
    SET released_at = NOW(), target_id = usage.id
    WHERE usage.kind = 'lesson_start' AND usage.target_id = ${lessonId}::uuid
      AND usage.released_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM learning_events AS event
        WHERE event.user_id = usage.user_id AND event.kind IN ('lesson','review')
          AND event.content_ids @> jsonb_build_object('lessonId', ${lessonId}::text)
      )
    RETURNING usage.user_id AS "userId"
  `)
  ).rows;

  return released.map(({ userId }) => getAllowanceCacheTag(userId));
}

/**
 * A run that wrote nothing ends what admitted it, so no one follows it for free. A learner who
 * played an earlier version keeps that start, but asking for the lesson again spends again. The
 * mark goes first, so a guest's failed attempt never counts as their path's one move.
 */
export async function endLessonWriting(tx: TransactionClient, lessonId: string) {
  await tx
    .update(tables.usageRecords)
    .set({ generated: false })
    .where(matching.usageRecords({ generated: true, kind: "lessonStart", targetId: lessonId }));

  return releaseUnplayedLessons(tx, lessonId);
}
