import "server-only";
import { type TransactionClient, matching, sameAs, tables } from "@zoonk/db";
import { StoreSubscriptionChangedError } from "./store-subscription-changed-error";

/** Writes only over the version that was read, so a save made since then refuses this one. */
export async function updateSubscriptionVersion(
  tx: TransactionClient,
  {
    data,
    id,
    signedAt,
  }: { data: Partial<typeof tables.subscriptions.$inferInsert>; id: string; signedAt: Date | null },
) {
  const [updated] = await tx
    .update(tables.subscriptions)
    .set(data)
    .where(matching.subscriptions({ id, providerSignedAt: sameAs(signedAt) }))
    .returning();

  if (!updated) {
    throw new StoreSubscriptionChangedError();
  }

  return updated;
}
