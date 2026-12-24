import "server-only";
import { type BrandChargeKind, type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { toCents, toMonthCents } from "./bill-amounts";

const KINDS = ["people", "ai", "lesson"] as const satisfies readonly BrandChargeKind[];

export type BillLine = { cents: number; count: number; kind: BrandChargeKind };

/** What the ledger says a month owes, in whole cents of its own currency. */
export async function readBillLines(
  db: Pick<TransactionClient, "brandCharge">,
  period: Pick<BrandPeriod, "id" | "usdRate">,
): Promise<BillLine[]> {
  const sums = await db.brandCharge.groupBy({
    _count: { id: true },
    _sum: { amountMicros: true },
    by: ["kind"],
    where: { amountMicros: { gt: 0 }, periodId: period.id },
  });

  return KINDS.flatMap((kind) => {
    const sum = sums.find((row) => row.kind === kind);
    const micros = sum?._sum.amountMicros ?? 0n;
    // People are counted in the month's own currency already.
    const cents = kind === "people" ? toCents(micros) : toMonthCents(micros, period);
    return sum && cents > 0 ? [{ cents, count: sum._count.id, kind }] : [];
  });
}
