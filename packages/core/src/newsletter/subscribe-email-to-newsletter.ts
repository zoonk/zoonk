import "server-only";
import { db, tables } from "@zoonk/db";
import { type NewsletterSource } from "@zoonk/db/enums";
import { type NewsletterSignupInput } from "./newsletter-contract";

/**
 * Anyone may type an address, so an existing row is left alone: a repeat can't change its language
 * or undo its owner turning it off, and the caller can't tell which happened.
 */
export async function subscribeEmailToNewsletter({
  email,
  locale,
  source,
}: NewsletterSignupInput & { source: Exclude<NewsletterSource, "app"> }): Promise<void> {
  await db
    .insert(tables.newsletterSubscribers)
    .values([{ email, locale, source }])
    .onConflictDoNothing();
}
