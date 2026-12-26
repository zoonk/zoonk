import { db, eq, tables } from "@zoonk/db";

/** As a card has from before we kept it. */
export async function forgetFirstDay(organizationId: string): Promise<void> {
  await db
    .update(tables.subscriptions)
    .set({ startedAt: null })
    .where(eq(tables.subscriptions.referenceId, organizationId));
}
