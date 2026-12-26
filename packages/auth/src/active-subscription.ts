import { type Filter } from "@zoonk/db";

export const ACTIVE_SUBSCRIPTION_STATUSES = ["active", "trialing"];

/** A renewal Stripe couldn't charge has no Plus left, but Stripe keeps trying to collect it. */
export const UNPAID_STATUSES = ["past_due", "unpaid"];

export function getActiveSubscriptionFilter(now: Date) {
  return {
    OR: [
      { provider: { notIn: ["apple", "google"] } },
      { endedAt: { isNull: true }, periodEnd: { gt: now }, provider: "apple" },
      /**
       * Google keeps a renewing subscription through its renewal and the silent grace after a
       * failed payment, until a read of it says otherwise (`checkGooglePlayRenewal`); a canceled
       * one lapses at its period end.
       */
      {
        OR: [{ cancelAtPeriodEnd: false }, { periodEnd: { gt: now } }],
        endedAt: { isNull: true },
        provider: "google",
      },
    ],
    status: { in: ACTIVE_SUBSCRIPTION_STATUSES },
  } satisfies Filter<"subscriptions">;
}

export function getUnpaidQuery(userId: string) {
  return {
    orderBy: { id: "desc" as const },
    where: { referenceId: userId, status: { in: UNPAID_STATUSES } },
  };
}

/** Permission callers must supply a fresh clock and client. */
export function getActiveSubscriptionQuery({ now, userId }: { now: Date; userId: string }) {
  return {
    orderBy: { id: "desc" as const },
    where: { ...getActiveSubscriptionFilter(now), referenceId: userId },
  };
}
