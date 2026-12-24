import "server-only";
import { executeSql, sql } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getNewsletterCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getNewsletterAccount } from "./_utils/newsletter-account";
import { type NewsletterResult } from "./get-newsletter";
import { type NewsletterUpdateInput } from "./newsletter-contract";

type Account = { email: string; userId: string };

/**
 * One statement each, so two saves from two devices can't interleave a read and a write. Both link
 * the row to the account, so deleting the account deletes it even when a save lands during the
 * deletion. Turning on keeps when and where a row that's already on started.
 */
async function turnOn({ account, locale }: { account: Account; locale: string }) {
  await executeSql(sql`
    INSERT INTO newsletter_subscribers (email, user_id, locale, source)
    VALUES (${account.email}, ${account.userId}::uuid, ${locale}, 'app')
    ON CONFLICT (email) DO UPDATE SET
      locale = EXCLUDED.locale,
      user_id = EXCLUDED.user_id,
      source = CASE WHEN newsletter_subscribers.unsubscribed_at IS NULL
        THEN newsletter_subscribers.source ELSE EXCLUDED.source END,
      subscribed_at = CASE WHEN newsletter_subscribers.unsubscribed_at IS NULL
        THEN newsletter_subscribers.subscribed_at ELSE now() END,
      unsubscribed_at = NULL`);
}

/** Off is kept as a row, even for an address that was never on, so a typed signup can't turn it on. */
async function turnOff({ account, locale }: { account: Account; locale: string }) {
  await executeSql(sql`
    INSERT INTO newsletter_subscribers (email, user_id, locale, source, unsubscribed_at)
    VALUES (${account.email}, ${account.userId}::uuid, ${locale}, 'app', now())
    ON CONFLICT (email) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      unsubscribed_at = COALESCE(newsletter_subscribers.unsubscribed_at, now())`);
}

/** The account's own address only; guests and unverified addresses get `accountRequired`. */
export async function setNewsletter(input: NewsletterUpdateInput): Promise<NewsletterResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const account = getNewsletterAccount(session.user);

  if (!account) {
    return { status: "accountRequired" };
  }

  const write = input.subscribed ? turnOn : turnOff;
  await write({ account, locale: input.locale });

  revalidateCacheTags([getNewsletterCacheTag(account.userId)]);

  return { newsletter: { subscribed: input.subscribed }, status: "ready" };
}
