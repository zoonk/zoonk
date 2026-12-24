import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { findUserActiveSubscription } from "@zoonk/core/subscriptions/find-user-active-subscription";
import { and, prisma } from "@zoonk/db";

export async function getUserSubscriptions(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [activeSubscriptions, canceled, incomplete] = await Promise.all([
    prisma.orm.public.Subscription.where((row) =>
      and(row.referenceId.eq(userId), row.status.in(["active", "trialing"])),
    ).all(),
    // End dates only break ties for legacy rows without a recorded cancellation time.
    prisma.orm.public.Subscription.where({ referenceId: userId, status: "canceled" })
      .orderBy([
        (row) => row.canceledAt.desc({ nulls: "last" }),
        (row) => row.endedAt.desc({ nulls: "last" }),
        (row) => row.periodEnd.desc({ nulls: "last" }),
        (row) => row.id.desc(),
      ])
      .first(),
    prisma.orm.public.Subscription.where({ referenceId: userId, status: "incomplete" })
      .orderBy([
        (row) => row.periodStart.desc({ nulls: "last" }),
        (row) => row.periodEnd.desc({ nulls: "last" }),
        (row) => row.id.desc(),
      ])
      .first(),
  ]);

  return { active: findUserActiveSubscription(activeSubscriptions), canceled, incomplete };
}
