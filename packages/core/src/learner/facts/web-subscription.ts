import "server-only";
import { UNPAID_STATUSES } from "@zoonk/auth/stripe/stop-web-plus";
import { db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../../cache/tags";

/** Store settlement can lag its purchase. Prefer an active website row over an unpaid one. */
export async function findWebSubscription(userId: string) {
  const subscriptions = await db.query.subscriptions.findMany({
    orderBy: { id: "desc" },
    where: {
      provider: "stripe",
      referenceId: userId,
      status: { in: ["active", ...UNPAID_STATUSES] },
      stripeSubscriptionId: { isNotNull: true },
    },
  });

  return (
    subscriptions.find((subscription) => subscription.status === "active") ??
    subscriptions[0] ??
    null
  );
}

export async function readWebSubscription(userId: string) {
  "use cache: private";
  cacheTag(getUserSubscriptionCacheTag(userId));
  return findWebSubscription(userId);
}
