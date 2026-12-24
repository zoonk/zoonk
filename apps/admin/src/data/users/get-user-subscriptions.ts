import "server-only";
import { subscriptionOrder } from "@/data/subscriptions/_utils/subscription-order";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { findUserActiveSubscription } from "@zoonk/core/subscriptions/find-user-active-subscription";
import { type SQL, db, desc, sql, type tables } from "@zoonk/db";

export async function getUserSubscriptions(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [activeSubscriptions, canceled, incomplete] = await Promise.all([
    db.query.subscriptions.findMany({
      where: { referenceId: userId, status: { in: ["active", "trialing"] } },
    }),
    db.query.subscriptions.findFirst({
      orderBy: canceledSubscriptionOrder,
      where: { referenceId: userId, status: "canceled" },
    }),
    db.query.subscriptions.findFirst({
      orderBy: subscriptionOrder,
      where: { referenceId: userId, status: "incomplete" },
    }),
  ]);

  return {
    active: findUserActiveSubscription(activeSubscriptions),
    canceled: canceled ?? null,
    incomplete: incomplete ?? null,
  };
}

/** End dates only break ties for legacy rows without a recorded cancellation time. */
function canceledSubscriptionOrder(subscription: typeof tables.subscriptions): SQL[] {
  return [
    sql`${subscription.canceledAt} DESC NULLS LAST`,
    sql`${subscription.endedAt} DESC NULLS LAST`,
    sql`${subscription.periodEnd} DESC NULLS LAST`,
    desc(subscription.id),
  ];
}
