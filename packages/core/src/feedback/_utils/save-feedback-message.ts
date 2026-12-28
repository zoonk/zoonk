import "server-only";
import { db, foundRow, tables } from "@zoonk/db";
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
  const feedback = foundRow(
    await db.insert(tables.feedback).values({ context, email, message, userId }).returning(),
  );

  const { error } = await sendFeedbackMessage({ context, email, message, subject });

  if (error) {
    logWarning("[saveFeedbackMessage] Failed to email feedback:", {
      error,
      feedbackId: feedback.id,
    });
  }

  return feedback;
}
