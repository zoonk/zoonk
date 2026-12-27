import { matching, sql, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows } from "./move-rows";

/**
 * The guest's reminder moves over when the account has none; otherwise the account's choices stay,
 * so it isn't offered again and a day already sent isn't sent twice.
 */
export async function mergeStudyReminder({
  guestSessionId,
  sessionId,
  ...context
}: GuestLinkContext & { guestSessionId?: string; sessionId?: string }) {
  const { guestUserId, transaction, userId } = context;

  if (guestSessionId && sessionId) {
    await transaction
      .update(tables.studyReminders)
      .set({ pushSessionId: sessionId })
      .where(
        matching.studyReminders({
          pushSession: { expiresAt: { gt: new Date() }, userId: guestUserId },
          pushSessionId: guestSessionId,
          userId: { in: [guestUserId, userId] },
        }),
      );
  }

  await moveRows(context, {
    key: [],
    table: tables.studyReminders,
    update: sql`
      offered_at = LEAST(study_reminders.offered_at, EXCLUDED.offered_at),
      processed_on = GREATEST(study_reminders.processed_on, EXCLUDED.processed_on),
      updated_at = clock_timestamp()`,
  });
}
