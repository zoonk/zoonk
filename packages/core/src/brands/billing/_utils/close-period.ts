import "server-only";
import { type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { chargePeople } from "../../../teams/money/_utils/charge-people";
import { getHeldLeft } from "../holds";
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

  const { count } = await tx.brandPeriod.updateMany({
    data: { closedAt: now, reservedMicros: 0 },
    where: { closedAt: null, id: period.id },
  });

  if (count === 0) {
    return;
  }

  await chargePeople(tx, period);
  const next = await findNextPeriod(tx, { now, period });

  const running = await tx.brandHold.updateManyAndReturn({
    data: next ? { periodId: next.id } : { settledAt: now },
    where: { periodId: period.id, settledAt: null },
  });

  if (next) {
    await tx.brandPeriod.update({
      data: {
        reservedMicros: { increment: running.reduce((sum, hold) => sum + getHeldLeft(hold), 0) },
      },
      where: { id: next.id },
    });
  }
}
