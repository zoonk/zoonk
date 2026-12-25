import { getActiveSubscriptionQuery } from "@zoonk/auth/active-subscription";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../cache/tags";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getSession } from "../users/get-session";

/** What somebody bought themselves. Whether they have Plus is `findPlus`: a company may pay for it. */
export function findActiveSubscriptionForUser({
  client = db,
  now,
  userId,
}: {
  client?: TransactionClient;
  now: Date;
  userId: string;
}) {
  return client.query.subscriptions
    .findFirst(getActiveSubscriptionQuery({ now, userId }))
    .then((row) => row ?? null);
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
