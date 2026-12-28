import "server-only";
import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { logWarning } from "@zoonk/utils/logger";
import { type StoredFeedbackContext } from "../contract";
import { sendFeedbackMessage } from "../send-feedback-message";

/**
 * Saves a message to the admin inbox and emails it to the team. Once it's saved, an email failure is
 * a warning, never thrown: the inbox already has it.
 */
export async function saveFeedbackMessage({
  context,
  email,
  message,
  subject,
  userId,
}: {
  context: StoredFeedbackContext;
  email: string | null;
  message: string;
  subject?: string;
  userId: string | null;
}) {
  const feedback = await db.transaction(async (tx) => {
    const id = context.contentId;

    if (userId && context.contentKind === "item" && id) {
      await tx
        .update(tables.items)
        .set({ retiredAt: new Date() })
        .where(
          matching.items({
            RAW: sql`exists (select 1 from ${tables.skillTests} where ${tables.skillTests.userId}=${userId} and ${tables.skillTests.questions} @> ${JSON.stringify([{ id }])}::jsonb)`,
            heldFor: "test",
            id,
            retiredAt: { isNull: true },
          }),
        );
    }

    return foundRow(
      await tx.insert(tables.feedback).values({ context, email, message, userId }).returning(),
    );
  });

  const { error } = await sendFeedbackMessage({ context, email, message, subject });

  if (error) {
    logWarning("[saveFeedbackMessage] Failed to email feedback:", {
      error,
      feedbackId: feedback.id,
    });
  }

  return feedback;
}
