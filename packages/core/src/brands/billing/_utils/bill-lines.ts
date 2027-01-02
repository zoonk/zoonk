import "server-only";
import {
  type BrandChargeKind,
  type BrandPeriod,
  type TransactionClient,
  count,
  matching,
  sum,
  tables,
} from "@zoonk/db";
import { toCents, toMonthCents } from "./bill-amounts";

const KINDS = ["people", "ai", "lesson"] as const satisfies readonly BrandChargeKind[];

export type BillLine = { cents: number; count: number; kind: BrandChargeKind };

/** What the ledger says a month owes, in whole cents of its own currency. */
export async function readBillLines(
  db: TransactionClient,
  period: Pick<BrandPeriod, "id" | "usdRate">,
): Promise<BillLine[]> {
  const sums = await db
    .select({
      charges: count(),
      kind: tables.brandCharges.kind,
      micros: sum(tables.brandCharges.amountMicros),
    })
    .from(tables.brandCharges)
    .where(matching.brandCharges({ amountMicros: { gt: 0n }, periodId: period.id }))
    .groupBy(tables.brandCharges.kind);

  return KINDS.flatMap((kind) => {
    const charged = sums.find((row) => row.kind === kind);
    const micros = BigInt(charged?.micros ?? 0);
    // People are counted in the month's own currency already.
    const cents = kind === "people" ? toCents(micros) : toMonthCents(micros, period);
    return charged && cents > 0 ? [{ cents, count: charged.charges, kind }] : [];
  });
}
