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
import { chargePeople } from "../../../teams/money/_utils/charge-people";
import { getHeldLeft, toEnded } from "../holds";
import { lockBill } from "./lock-bill";
import { findNextPeriod } from "./period";

/**
 * Closes a period: nothing is added to it again. Its people are counted, and work still running moves to the plan's
 * next one, where its calls are charged, or ends its hold when that was the plan's last. Closing twice changes
 * nothing.
 */
export async function closePeriod(tx: TransactionClient, period: BrandPeriod): Promise<void> {
  await lockBill(tx, period.organizationId);
  const now = new Date();

  const count =
    (
      await tx
        .update(tables.brandPeriods)
        .set({ closedAt: now, reservedMicros: 0n })
        .where(matching.brandPeriods({ closedAt: { isNull: true }, id: period.id }))
    ).rowCount ?? 0;

  if (count === 0) {
    return;
  }

  await chargePeople(tx, period);
  const next = await findNextPeriod(tx, { now, period });

  const running = await tx
    .update(tables.brandHolds)
    .set(next ? { periodId: next.id } : toEnded(now))
    .where(matching.brandHolds({ periodId: period.id, settledAt: { isNull: true } }))
    .returning();

  if (next) {
    foundRow(
      await tx
        .update(tables.brandPeriods)
        .set({
          reservedMicros: sql`${tables.brandPeriods.reservedMicros} + ${running.reduce((sum, hold) => sum + getHeldLeft(hold), 0)}`,
        })
        .where(eq(tables.brandPeriods.id, next.id))
        .returning({ id: tables.brandPeriods.id }),
    );
  }
}
