import { db, eq, tables } from "@zoonk/db";

/** Stripe couldn't charge the card, and the plan has stopped since `pausedAt`. */
export async function failCard({
  id,
  organizationId,
  pausedAt,
}: {
  id: string;
  organizationId: string;
  pausedAt: Date;
}): Promise<void> {
  await db
    .update(tables.subscriptions)
    .set({ status: "past_due" })
    .where(eq(tables.subscriptions.id, id));

  await db
    .update(tables.brandPeriods)
    .set({ pauses: [pausedAt] })
    .where(eq(tables.brandPeriods.organizationId, organizationId));
}
