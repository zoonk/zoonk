import { matching, sql, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows } from "./move-rows";

/** The guest turned a reminder on after the account's was last saved, such as on the way to this login. */
const guestAskedLast = sql`(
  (EXCLUDED.email_on OR EXCLUDED.push_on) AND EXCLUDED.enabled_at > study_reminders.updated_at
)`;

const takeGuestPhone = sql`(${guestAskedLast} AND EXCLUDED.push_on)`;

/**
 * The guest's reminder moves over when the account has none. Otherwise what was asked for last sets
 * the time, and a channel the account has on stays on. It isn't offered again, and a day already
 * sent isn't sent twice.
 */
export async function mergeStudyReminder({
  guestSessionId,
  sessionId,
  ...context
}: GuestLinkContext & { guestSessionId?: string; sessionId?: string }) {
  const { guestUserId, transaction, userId } = context;

  await moveRows(context, {
    key: [],
    table: tables.studyReminders,
    update: sql`
      email_on = study_reminders.email_on OR (${guestAskedLast} AND EXCLUDED.email_on) IS TRUE,
      push_on = study_reminders.push_on OR ${takeGuestPhone} IS TRUE,
      push_label = CASE WHEN ${takeGuestPhone} THEN EXCLUDED.push_label ELSE study_reminders.push_label END,
      push_platform = CASE WHEN ${takeGuestPhone} THEN EXCLUDED.push_platform ELSE study_reminders.push_platform END,
      push_session_id = CASE WHEN ${takeGuestPhone} THEN EXCLUDED.push_session_id ELSE study_reminders.push_session_id END,
      push_token = CASE WHEN ${takeGuestPhone} THEN EXCLUDED.push_token ELSE study_reminders.push_token END,
      enabled_at = CASE WHEN ${guestAskedLast} THEN EXCLUDED.enabled_at ELSE study_reminders.enabled_at END,
      locale = CASE WHEN ${guestAskedLast} THEN EXCLUDED.locale ELSE study_reminders.locale END,
      time = CASE WHEN ${guestAskedLast} THEN EXCLUDED.time ELSE study_reminders.time END,
      offered_at = LEAST(study_reminders.offered_at, EXCLUDED.offered_at),
      processed_on = GREATEST(study_reminders.processed_on, EXCLUDED.processed_on),
      updated_at = clock_timestamp()`,
  });

  if (guestSessionId && sessionId) {
    await transaction
      .update(tables.studyReminders)
      .set({ pushSessionId: sessionId })
      .where(
        matching.studyReminders({
          pushSession: { expiresAt: { gt: new Date() }, userId: guestUserId },
          pushSessionId: guestSessionId,
          userId,
        }),
      );
  }
}
