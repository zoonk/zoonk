import { type Filter, type TransactionClient, and, or } from "@zoonk/db";

export const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "trialing"];

export function isActiveSubscription(now: Date): Filter<"Subscription"> {
  return (row) =>
    and(
      row.status.in(ACTIVE_SUBSCRIPTION_STATUSES),
      or(
        row.provider.notIn(["apple", "google"]),
        and(row.endedAt.isNull(), row.periodEnd.gt(now), row.provider.eq("apple")),
        /**
         * Google keeps a renewing subscription through its renewal and the silent grace after a
         * failed payment, until a read of it says otherwise (`checkGooglePlayRenewal`); a canceled
         * one lapses at its period end.
         */
        and(
          or(row.cancelAtPeriodEnd.eq(false), row.periodEnd.gt(now)),
          row.endedAt.isNull(),
          row.provider.eq("google"),
        ),
      ),
    );
}

/** A learner's active subscriptions, newest first. Permission callers must supply a fresh clock and client. */
export function activeSubscriptions(
  client: Pick<TransactionClient, "orm">,
  { now, userId }: { now: Date; userId: string },
) {
  return client.orm.public.Subscription.where({ referenceId: userId })
    .where(isActiveSubscription(now))
    .orderBy((row) => row.id.desc());
}
