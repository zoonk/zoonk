import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { getNewsletterAccount } from "../newsletter/_utils/newsletter-account";
import { getSession } from "./get-session";
import { type MessageLanguageInput } from "./message-language-contract";

/**
 * The learner switched the app's language, so what Zoonk sends them follows. It only changes what
 * they already asked for: no reminder or newsletter row starts here.
 */
export async function setMessageLanguage({
  locale,
}: MessageLanguageInput): Promise<{ status: "saved" | "unauthorized" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const newsletter = getNewsletterAccount(session.user);

  await Promise.all([
    db
      .update(tables.studyReminders)
      .set({ locale })
      .where(eq(tables.studyReminders.userId, session.user.id)),
    newsletter &&
      db
        .update(tables.newsletterSubscribers)
        .set({ locale })
        .where(eq(tables.newsletterSubscribers.email, newsletter.email)),
  ]);

  return { status: "saved" };
}
