import { type LearningEvent, type TransactionClient, foundRow, sql, tables } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { getLearnerLocalTime } from "../learner/_utils/local-time";

type LedgerIdentity = Pick<LearningEvent, "kind" | "startedAt" | "titleSnapshot" | "userId"> &
  Partial<Pick<LearningEvent, "goalId" | "lessonKind">> & {
    /** Plain content ids without foreign keys, so the row outlives the content. */
    contentIds: JsonObject;
    timeZone: string;
  };

/** Start with endedAt unset so abandoned activities count against completion rates. */
export function startLearningEvent(
  tx: TransactionClient,
  { startedAt, timeZone, ...event }: LedgerIdentity,
) {
  return tx
    .insert(tables.learningEvents)
    .values({ ...event, startedAt, ...getLearnerLocalTime({ date: startedAt, timeZone }) })
    .returning()
    .then(foundRow);
}

export async function mergeLearningEventContentIds(
  tx: TransactionClient,
  eventId: string,
  contentIds: JsonObject,
): Promise<void> {
  await tx.execute(sql`
    UPDATE learning_events
    SET content_ids = (CASE WHEN jsonb_typeof(content_ids) = 'object'
      THEN content_ids ELSE '{}'::jsonb END) || ${JSON.stringify(contentIds)}::jsonb
    WHERE id = ${eventId}::uuid
  `);
}
