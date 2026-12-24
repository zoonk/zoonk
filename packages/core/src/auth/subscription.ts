import { getActiveSubscriptionQuery } from "@zoonk/auth/active-subscription";
import { type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getSession } from "../users/get-session";

/** What somebody bought themselves. Whether they have Plus is `findPlus`: a company may pay for it. */
export function findActiveSubscriptionForUser({
  client = prisma,
  now,
  userId,
}: {
  client?: TransactionClient;
  now: Date;
  userId: string;
}) {
  return client.subscription.findFirst(getActiveSubscriptionQuery({ now, userId }));
}

/** For the screens that show or change what they bought. */
export async function getActiveSubscription() {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  cacheTag(getUserSubscriptionCacheTag(session.user.id));
  return readActiveSubscription(session.user.id);
}
