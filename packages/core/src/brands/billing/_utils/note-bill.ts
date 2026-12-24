import "server-only";
import { type BrandBillNoticeKind, type BrandPeriod, type TransactionClient } from "@zoonk/db";
import { MICROS_PER_DOLLAR } from "./bill-amounts";
import { type BillTerms } from "./bill-terms";
import { getLimitInDollars, getRoom } from "./period";

/** A month is far above the last at twice its usage and this much more. */
const JUMP_DOLLARS = 25;
const JUMP_MICROS = BigInt(JUMP_DOLLARS * MICROS_PER_DOLLAR);

type Bill = { period: BrandPeriod; terms: BillTerms };

function isNearLimit({ period, terms: { fixedMicros, limitMicros } }: Bill): boolean {
  if (limitMicros === null) {
    return false;
  }

  const near = (getLimitInDollars({ limitMicros, usdRate: period.usdRate }) * 4n) / 5n;
  return fixedMicros < near && fixedMicros + period.settledMicros >= near;
}

async function isFarAboveLast(tx: TransactionClient, period: BrandPeriod): Promise<boolean> {
  if (period.settledMicros < JUMP_MICROS) {
    return false;
  }

  const last = await tx.brandPeriod.findFirst({
    orderBy: { startsAt: "desc" },
    select: { settledMicros: true },
    where: { organizationId: period.organizationId, startsAt: { lt: period.startsAt } },
  });

  return (
    last !== null &&
    period.settledMicros >= last.settledMicros * 2n &&
    period.settledMicros >= last.settledMicros + JUMP_MICROS
  );
}

async function listReached(tx: TransactionClient, bill: Bill): Promise<BrandBillNoticeKind[]> {
  const room = getRoom(bill);

  if (room === null) {
    return (await isFarAboveLast(tx, bill.period)) ? ["usageJump"] : [];
  }

  if (room < bill.terms.startMicros) {
    return ["limitReached"];
  }

  return isNearLimit(bill) ? ["limitNear"] : [];
}

/** Records what the owners must hear about a bill, once a period. The hourly run emails it. */
export async function noteBill(tx: TransactionClient, bill: Bill): Promise<void> {
  const kinds = await listReached(tx, bill);

  if (kinds.length > 0) {
    await tx.brandBillNotice.createMany({
      data: kinds.map((kind) => ({ kind, periodId: bill.period.id })),
      skipDuplicates: true,
    });
  }
}
