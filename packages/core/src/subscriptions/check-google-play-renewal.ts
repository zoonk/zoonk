import { type Filter, db } from "@zoonk/db";
import { saveGooglePlayPurchase } from "./reconcile-google-play-subscription";

/**
 * The stored period end isn't the end of access: Google may have renewed the purchase, extended its
 * grace or still be retrying a payment. So a purchase is due once its period is over, and while an
 * acknowledgement is pending, which Google waits three days for.
 */
function getDueFilter(now: Date) {
  return {
    OR: [{ periodEnd: { lte: now } }, { providerAcknowledged: false }],
    endedAt: { isNull: true },
    provider: "google",
    status: "active",
  } satisfies Filter<"subscriptions">;
}

/** Internal, for the daily sweep: the backup for a notification from Google that never came. */
export async function listDueGooglePlayRenewals(): Promise<string[]> {
  const due = await db.query.subscriptions.findMany({
    columns: { id: true },
    where: getDueFilter(new Date()),
  });

  return due.map(({ id }) => id);
}

/** Asks Google about a due purchase and saves its answer. One no longer due is left alone. */
export async function checkGooglePlayRenewal(subscriptionId: string): Promise<void> {
  const due = await db.query.subscriptions.findFirst({
    where: { ...getDueFilter(new Date()), id: subscriptionId },
  });

  if (!due?.providerSubscriptionId) {
    return;
  }

  await saveGooglePlayPurchase({
    eventId: null,
    findOwner: async (_purchase, seen) => seen?.referenceId ?? null,
    purchaseToken: due.providerSubscriptionId,
  });
}
