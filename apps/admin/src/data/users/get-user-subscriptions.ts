import "server-only";
import { getSubscriptionOrderBy } from "@/data/subscriptions/_utils/subscription-order";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { findUserActiveSubscription } from "@zoonk/core/subscriptions/find-user-active-subscription";
import { prisma } from "@zoonk/db";

export async function getUserSubscriptions(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [activeSubscriptions, canceled, incomplete] = await Promise.all([
    prisma.subscription.findMany({
      where: { referenceId: userId, status: { in: ["active", "trialing"] } },
    }),
    prisma.subscription.findFirst({
      orderBy: getCanceledSubscriptionOrderBy(),
      where: { referenceId: userId, status: "canceled" },
    }),
    prisma.subscription.findFirst({
      orderBy: getSubscriptionOrderBy(),
      where: { referenceId: userId, status: "incomplete" },
    }),
  ]);

  return { active: findUserActiveSubscription(activeSubscriptions), canceled, incomplete };
}

/** End dates only break ties for legacy rows without a recorded cancellation time. */
function getCanceledSubscriptionOrderBy() {
  return [
    { canceledAt: { nulls: "last" as const, sort: "desc" as const } },
    { endedAt: { nulls: "last" as const, sort: "desc" as const } },
    { periodEnd: { nulls: "last" as const, sort: "desc" as const } },
    { id: "desc" as const },
  ];
}
