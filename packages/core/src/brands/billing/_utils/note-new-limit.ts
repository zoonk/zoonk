import "server-only";
import { matching, tables, type TransactionClient } from "@zoonk/db";
import { readBillTerms } from "./bill-terms";
import { noteBill } from "./note-bill";
import { openPeriod } from "./period";

/** A new limit is a new line to cross, so the owners hear about it again. */
export async function noteNewLimit(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const period = await openPeriod(tx, { now, organizationId });

  if (!period) {
    return;
  }

  await tx
    .delete(tables.brandBillNotices)
    .where(
      matching.brandBillNotices({
        kind: { in: ["limitNear", "limitReached"] },
        periodId: period.id,
      }),
    );

  await noteBill(tx, { period, terms: await readBillTerms(tx, organizationId) });
}
