import "server-only";
import { type Filter, type TransactionClient, and, or, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { io } from "next/cache";

/** A failed renewal keeps its access for a week from the start of the unpaid period. */
function liveSubscriptionWhere(now: Date): Filter<"Subscription"> {
  const graceStart = new Date(now.getTime() - MS_PER_WEEK);

  return (row) =>
    and(
      or(
        row.status.in(["active", "trialing"]),
        and(row.periodStart.gt(graceStart), row.periodStart.lte(now), row.status.eq("past_due")),
      ),
      row.endedAt.isNull(),
      row.provider.eq("stripe"),
    );
}

/** Which of these companies pay for their page now. */
export async function findSubscribedBrands(organizationIds: readonly string[]) {
  if (organizationIds.length === 0) {
    return new Set<string>();
  }

  await io();

  const subscriptions = await prisma.orm.public.Subscription.where(
    liveSubscriptionWhere(new Date()),
  )
    .where((row) => row.referenceId.in([...organizationIds]))
    .select("referenceId")
    .all();

  return new Set(subscriptions.map((subscription) => subscription.referenceId));
}

/** The first of two paid at once, which is the one that stays. */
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

  return db.orm.public.Subscription.where(liveSubscriptionWhere(now ?? new Date()))
    .where({ referenceId: organizationId })
    .orderBy((row) => row.id.asc())
    .select("cancelAt", "cancelAtPeriodEnd", "id", "periodEnd", "periodStart", "status")
    .first();
}
