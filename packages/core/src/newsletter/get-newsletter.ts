import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getNewsletterCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getNewsletterAccount } from "./_utils/newsletter-account";
import { type NewsletterView } from "./newsletter-contract";

export type NewsletterResult =
  | { newsletter: NewsletterView; status: "ready" }
  | { status: "accountRequired" }
  | { status: "unauthorized" };

/** On when the account's address is subscribed, wherever it was typed first. */
export async function getNewsletter(): Promise<NewsletterResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const account = getNewsletterAccount(session.user);

  if (!account) {
    return { status: "accountRequired" };
  }

  cacheTag(getNewsletterCacheTag(account.userId));

  const subscriber = await prisma.newsletterSubscriber.findUnique({
    select: { unsubscribedAt: true },
    where: { email: account.email },
  });

  return {
    newsletter: { subscribed: Boolean(subscriber && !subscriber.unsubscribedAt) },
    status: "ready",
  };
}
