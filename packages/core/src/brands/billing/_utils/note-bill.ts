import "server-only";
import {
  type BrandBillNoticeKind,
  type BrandPeriod,
  type TransactionClient,
  desc,
  tables,
} from "@zoonk/db";
import { sumOtherMonths } from "../../../teams/money/_utils/ai-ceiling";
import { MICROS_PER_DOLLAR } from "./bill-amounts";
import { type BillTerms } from "./bill-terms";
import { type Held, listHeld } from "./held";
import { getCeilingRoom, getLimitInDollars, getLimitRoom } from "./period";

/** A month is far above the last at twice its usage and this much more. */
const JUMP_DOLLARS = 25;
const JUMP_MICROS = BigInt(JUMP_DOLLARS * MICROS_PER_DOLLAR);

type Bill = { period: BrandPeriod; terms: BillTerms };
type HeldBill = Bill & { held: readonly Held[] };

function isNearLimit({ period, terms: { fixedMicros, limitMicros } }: Bill): boolean {
  if (limitMicros === null) {
    return false;
  }

  const near = (getLimitInDollars({ limitMicros, usdRate: period.usdRate }) * 4n) / 5n;
  return fixedMicros < near && fixedMicros + period.settledMicros >= near;
}

/**
 * For Teams a first month comes after nothing, so it's far above as soon as it's that much. A brand paid for its
 * first month at checkout, and its email compares two months.
 */
async function isFarAboveLast(
  tx: TransactionClient,
  { period, terms: { product } }: Bill,
): Promise<boolean> {
  if (period.settledMicros < JUMP_MICROS) {
    return false;
  }

  const last = await tx.query.brandPeriods.findFirst({
    columns: { settledMicros: true },
    orderBy: (row) => [desc(row.startsAt), desc(row.id)],
    where: { organizationId: period.organizationId, startsAt: { lt: period.startsAt } },
  });

  if (!last && product === "brands") {
    return false;
  }

  const before = last?.settledMicros ?? 0n;
  return period.settledMicros >= before * 2n && period.settledMicros >= before + JUMP_MICROS;
}

/** How close the limit the company set is. Null while it's far, and without one. */
export function getLimitState(bill: HeldBill): "near" | "reached" | null {
  const room = getLimitRoom(bill);

  if (room === null) {
    return null;
  }

  if (room < bill.terms.startMicros) {
    return "reached";
  }

  return isNearLimit(bill) ? "near" : null;
}

const LIMIT_KINDS = { near: "limitNear", reached: "limitReached" } as const;

async function listOfLimit(tx: TransactionClient, bill: HeldBill): Promise<BrandBillNoticeKind[]> {
  if (bill.terms.limitMicros === null) {
    return (await isFarAboveLast(tx, bill)) ? ["usageJump"] : [];
  }

  const state = getLimitState(bill);
  return state ? [LIMIT_KINDS[state]] : [];
}

/** How close our own ceiling is. Null while it's far, and once there's none. */
export function getCeilingState(bill: HeldBill): "near" | "reached" | null {
  const room = getCeilingRoom(bill);
  const { ceiling, startMicros } = bill.terms;

  if (!ceiling || room === null) {
    return null;
  }

  if (room < startMicros) {
    return "reached";
  }

  return sumOtherMonths(ceiling, bill.period) + bill.period.settledMicros >=
    (ceiling.micros * 4n) / 5n
    ? "near"
    : null;
}

const CEILING_KINDS = { near: "ceilingNear", reached: "ceilingReached" } as const;

async function listReached(tx: TransactionClient, bill: HeldBill): Promise<BrandBillNoticeKind[]> {
  const state = getCeilingState(bill);
  return [...(await listOfLimit(tx, bill)), ...(state ? [CEILING_KINDS[state]] : [])];
}

/** Records what the owners must hear about a bill, once a period. The hourly run emails it. */
export async function noteBill(tx: TransactionClient, bill: Bill): Promise<void> {
  const { organizationId } = bill.period;
  const kinds = await listReached(tx, { ...bill, held: await listHeld(tx, [organizationId]) });

  if (kinds.length > 0) {
    await tx
      .insert(tables.brandBillNotices)
      .values(kinds.map((kind) => ({ kind, periodId: bill.period.id })))
      .onConflictDoNothing();
  }
}
