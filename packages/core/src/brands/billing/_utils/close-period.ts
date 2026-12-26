import "server-only";
import { type BrandPeriod, type TransactionClient, matching, tables } from "@zoonk/db";
import { chargePeople } from "../../../teams/money/_utils/charge-people";
import { lockBill } from "./lock-bill";

/**
 * Closes a period: nothing is added to it again, and its people are counted. Work still going on is charged on the
 * month its plan is in by then (`findNextPeriod`). Closing twice changes nothing.
 */
export async function closePeriod(tx: TransactionClient, period: BrandPeriod): Promise<void> {
  await lockBill(tx, period.organizationId);

  const count =
    (
      await tx
        .update(tables.brandPeriods)
        .set({ closedAt: new Date() })
        .where(matching.brandPeriods({ closedAt: { isNull: true }, id: period.id }))
    ).rowCount ?? 0;

  if (count === 0) {
    return;
  }

  await chargePeople(tx, period);
}
