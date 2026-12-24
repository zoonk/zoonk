import "server-only";
import { UNPAID_STATUSES } from "@zoonk/auth/stripe/stop-web-plus";
import { and, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../../cache/tags";

/** Store settlement can lag its purchase. Prefer an active website row over an unpaid one. */
export async function findWebSubscription(userId: string) {
  const subscriptions = await prisma.orm.public.Subscription.where((row) =>
    and(
      row.provider.eq("stripe"),
      row.referenceId.eq(userId),
      row.status.in(["active", ...UNPAID_STATUSES]),
      row.stripeSubscriptionId.isNotNull(),
    ),
  )
    .orderBy((row) => row.id.desc())
    .all();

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
