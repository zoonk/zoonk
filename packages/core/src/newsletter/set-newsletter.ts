import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getNewsletterCacheTag } from "../cache/tags";
import { getSession } from "../users/get-session";
import { getNewsletterAccount } from "./_utils/newsletter-account";
import { type NewsletterResult } from "./get-newsletter";
import { type NewsletterUpdateInput } from "./newsletter-contract";

type Account = { email: string; userId: string };

/**
 * Both branches link the row to the account, so deleting the account deletes it even when this
 * write lands while the deletion runs. A row that's already on keeps when and where it started.
 */
async function turnOn({ account, locale }: { account: Account; locale: string }) {
  const current = await prisma.newsletterSubscriber.findUnique({
    select: { unsubscribedAt: true },
    where: { email: account.email },
  });

  const restart = !current || current.unsubscribedAt !== null;

  await prisma.newsletterSubscriber.upsert({
    create: { email: account.email, locale, source: "app", userId: account.userId },
    update: {
      locale,
      userId: account.userId,
      ...(restart && { source: "app", subscribedAt: new Date(), unsubscribedAt: null }),
    },
    where: { email: account.email },
  });
}

/** Off is kept as a row, so a later typed signup for the address can't turn it back on. */
async function turnOff(account: Account) {
  await prisma.newsletterSubscriber.updateMany({
    data: { unsubscribedAt: new Date(), userId: account.userId },
    where: { email: account.email, unsubscribedAt: null },
  });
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

  await (input.subscribed ? turnOn({ account, locale: input.locale }) : turnOff(account));

  revalidateCacheTags([getNewsletterCacheTag(account.userId)]);

  return { newsletter: { subscribed: input.subscribed }, status: "ready" };
}
