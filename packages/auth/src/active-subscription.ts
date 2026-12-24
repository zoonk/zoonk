import {
  type DateValue,
  type Filter,
  type IdValue,
  type TransactionClient,
  and,
  or,
  param,
  preparedRead,
  prisma,
} from "@zoonk/db";

export const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "trialing"];

export function isActiveSubscription(now: DateValue): Filter<"Subscription"> {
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
  { now, userId }: { now: DateValue; userId: IdValue },
) {
  return client.orm.public.Subscription.where({ referenceId: userId })
    .where(isActiveSubscription(now))
    .orderBy((row) => row.id.desc());
}

/** The newest one, which most pages ask for. Takes the caller's clock and client as above. */
export const readActiveSubscriptionRow = preparedRead(
  { now: param.date, userId: param.uuid },
  (values) => activeSubscriptions(prisma, values).prepared.first(),
);
