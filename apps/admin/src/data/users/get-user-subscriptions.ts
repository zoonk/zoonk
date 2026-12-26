import "server-only";
import { subscriptionOrder } from "@/data/subscriptions/_utils/subscription-order";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  ACTIVE_SUBSCRIPTION_STATUSES,
  getActiveSubscriptionQuery,
  getUnpaidQuery,
} from "@zoonk/auth/active-subscription";
import { type SQL, db, desc, sql, type tables } from "@zoonk/db";

export async function getUserSubscriptions(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [usable, recorded, unpaid, canceled, incomplete] = await Promise.all([
    db.query.subscriptions.findMany(getActiveSubscriptionQuery({ now: new Date(), userId })),
    db.query.subscriptions.findMany({
      orderBy: subscriptionOrder,
      where: { referenceId: userId, status: { in: ACTIVE_SUBSCRIPTION_STATUSES } },
    }),
    db.query.subscriptions.findFirst(getUnpaidQuery(userId)),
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
    active: usable[0] ?? null,
    canceled: canceled ?? null,
    incomplete: incomplete ?? null,
    /** A store's period ended before its notice reached us, so the row still says active. */
    lapsed: recorded.find((row) => !usable.some(({ id }) => id === row.id)) ?? null,
    unpaid: unpaid ?? null,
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
