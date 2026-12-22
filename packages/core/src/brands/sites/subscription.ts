import "server-only";
import { type SubscriptionWhereInput, type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { io } from "next/cache";

/** A failed renewal keeps its access for a week from the start of the unpaid period. */
function liveSubscriptionWhere(now: Date): SubscriptionWhereInput {
  return {
    OR: [
      { status: { in: ["active", "trialing"] } },
      { periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now }, status: "past_due" },
    ],
    endedAt: null,
    provider: "stripe",
  };
}

/** Which of these companies pay for their page now. */
export async function findSubscribedBrands(organizationIds: readonly string[]) {
  if (organizationIds.length === 0) {
    return new Set<string>();
  }

  await io();

  const subscriptions = await prisma.subscription.findMany({
    select: { referenceId: true },
    where: { ...liveSubscriptionWhere(new Date()), referenceId: { in: [...organizationIds] } },
  });

  return new Set(subscriptions.map((subscription) => subscription.referenceId));
}

export async function findBrandSubscription({
  organizationId,
  now,
  db = prisma,
}: {
  organizationId: string;
  now?: Date;
  db?: TransactionClient;
}) {
  if (!now) {
    await io();
  }

  return db.subscription.findFirst({
    orderBy: { id: "desc" },
    select: {
      cancelAt: true,
      cancelAtPeriodEnd: true,
      id: true,
      periodEnd: true,
      periodStart: true,
      status: true,
    },
    where: { ...liveSubscriptionWhere(now ?? new Date()), referenceId: organizationId },
  });
}
