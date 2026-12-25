import "server-only";
import {
  type BrandPeriod,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { lockBill } from "./_utils/lock-bill";

/**
 * Months that had opened under plans whose days another one has now, from its first day on. What was used in them
 * goes on the new plan's bill with their days, so no bill is left for days that aren't its own. Only open ones: a
 * plan can't start on a day that's on a closed bill.
 */
export async function moveMonths(
  tx: TransactionClient,
  {
    from,
    subscriptionIds,
    to,
  }: {
    /** The new plan's first moment. */
    from: Date;
    subscriptionIds: readonly string[];
    to: BrandPeriod;
  },
): Promise<void> {
  await lockBill(tx, to.organizationId);

  const months = await tx.query.brandPeriods.findMany({
    where: {
      closedAt: { isNull: true },
      startsAt: { gte: from },
      subscriptionId: { in: [...subscriptionIds] },
    },
  });

  for (const { id, reservedMicros, settledMicros } of months) {
    const old = { periodId: id };
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection, and each adds to the same month.
    await tx.update(tables.brandHolds).set({ periodId: to.id }).where(matching.brandHolds(old));
    // oxlint-disable-next-line no-await-in-loop -- The same.
    await tx.update(tables.brandCharges).set({ periodId: to.id }).where(matching.brandCharges(old));
    // oxlint-disable-next-line no-await-in-loop -- The same.
    await tx.delete(tables.brandBillNotices).where(matching.brandBillNotices(old));
    // oxlint-disable-next-line no-await-in-loop -- The same.
    await tx.delete(tables.brandPeriods).where(eq(tables.brandPeriods.id, id));

    foundRow(
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await tx
        .update(tables.brandPeriods)
        .set({
          reservedMicros: sql`${tables.brandPeriods.reservedMicros} + ${reservedMicros}`,
          settledMicros: sql`${tables.brandPeriods.settledMicros} + ${settledMicros}`,
        })
        .where(eq(tables.brandPeriods.id, to.id))
        .returning({ id: tables.brandPeriods.id }),
    );
  }
}
