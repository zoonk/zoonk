import "server-only";
import {
  type BrandBillNoticeKind,
  type BrandPeriod,
  type TransactionClient,
  tables,
} from "@zoonk/db";
import { MICROS_PER_DOLLAR, NEW_LESSON_MICROS, SUBSCRIPTION_MICROS } from "./bill-amounts";
import { getRoom } from "./period";

/** A month is far above the last at twice its usage and this much more. */
const JUMP_DOLLARS = 25;
const JUMP_MICROS = BigInt(JUMP_DOLLARS * MICROS_PER_DOLLAR);

function isNearLimit({ limit, period }: { limit: bigint; period: BrandPeriod }): boolean {
  const near = (limit * 4n) / 5n;
  return SUBSCRIPTION_MICROS < near && SUBSCRIPTION_MICROS + period.settledMicros >= near;
}

async function isFarAboveLast(tx: TransactionClient, period: BrandPeriod): Promise<boolean> {
  if (period.settledMicros < JUMP_MICROS) {
    return false;
  }

  const last = await tx.query.brandPeriods.findFirst({
    columns: { settledMicros: true },
    orderBy: { startsAt: "desc" },
    where: { organizationId: period.organizationId, startsAt: { lt: period.startsAt } },
  });

  return (
    last !== undefined &&
    period.settledMicros >= last.settledMicros * 2n &&
    period.settledMicros >= last.settledMicros + JUMP_MICROS
  );
}

async function listReached(
  tx: TransactionClient,
  { limit, period }: { limit: bigint | null; period: BrandPeriod },
): Promise<BrandBillNoticeKind[]> {
  const room = getRoom({ limit, period });

  if (limit === null || room === null) {
    return (await isFarAboveLast(tx, period)) ? ["usageJump"] : [];
  }

  if (room < NEW_LESSON_MICROS) {
    return ["limitReached"];
  }

  return isNearLimit({ limit, period }) ? ["limitNear"] : [];
}

/** Records what the owners must hear about a bill, once a period. The hourly run emails it. */
export async function noteBill(
  tx: TransactionClient,
  { limit, period }: { limit: bigint | null; period: BrandPeriod },
): Promise<void> {
  const kinds = await listReached(tx, { limit, period });

  if (kinds.length > 0) {
    await tx
      .insert(tables.brandBillNotices)
      .values(kinds.map((kind) => ({ kind, periodId: period.id })))
      .onConflictDoNothing();
  }
}
