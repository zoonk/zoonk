import "server-only";
import { type BrandChargeKind, type BrandHold, type TransactionClient, found } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import {
  FINISHED_LESSON_MICROS,
  SUBSCRIPTION_MICROS,
  toFinishKey,
  toWorkKey,
} from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { findNextPeriod, readLimit } from "./_utils/period";
import { endHold, settleHoldInWrite } from "./holds";

/** The hold's own bill, or the same plan's next one when a renewal closed it while the work ran. */
async function findChargePeriod(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
) {
  const period = await tx.orm.public.BrandPeriod.where({ id: hold.periodId }).firstOrThrow();
  return period.closedAt ? findNextPeriod(tx, { now, period }) : period;
}

/** A company never pays past its limit: we absorb what admitted work goes over. */
function capToLimit({
  limit,
  micros,
  settled,
}: {
  limit: bigint | null;
  micros: number;
  settled: bigint;
}): number {
  if (limit === null) {
    return micros;
  }

  const left = limit - SUBSCRIPTION_MICROS - settled;
  return left <= 0n ? 0 : Math.min(micros, Number(left));
}

type ChargeInput = {
  holdId: string;
  kind: BrandChargeKind;
  lessonId?: string | null;
  micros: number;
  occurredAt: Date;
  sourceKey: string;
};

/**
 * Adds one line to the bill of the company whose hold admitted the work, in the write that records
 * the work. `sourceKey` makes a repeat add nothing. Work that outlived its plan's last bill is ours.
 */
export async function chargeHold(
  tx: TransactionClient,
  { holdId, kind, lessonId, micros, occurredAt, sourceKey }: ChargeInput,
): Promise<void> {
  const { organizationId } = await tx.orm.public.BrandHold.where({ id: holdId })
    .select("organizationId")
    .firstOrThrow();

  await lockBill(tx, organizationId);

  const now = new Date();
  const hold = await tx.orm.public.BrandHold.where({ id: holdId }).firstOrThrow();
  const period = await findChargePeriod(tx, { hold, now });

  if (!period) {
    reportFailure("A company's work ended after its last bill, so Zoonk pays for it", {
      tags: { "brand.hold": hold.id },
    });

    return;
  }

  const limit = await readLimit(tx, organizationId);
  const amountMicros = capToLimit({ limit, micros, settled: period.settledMicros });

  const count = await tx.orm.public.BrandCharge.createAndCount(
    [
      {
        amountMicros,
        kind,
        lessonId: lessonId ?? hold.lessonId,
        occurredAt,
        organizationId,
        periodId: period.id,
        sourceKey,
      },
    ],
    { onConflict: "skip" },
  );

  if (count === 0) {
    return;
  }

  const used = hold.settledMicros ?? 0;
  const freed = hold.settledAt ? 0 : Math.min(micros, Math.max(0, hold.heldMicros - used));

  const charged = await found(
    tx.orm.public.BrandHold.where({ id: hold.id }).updateAll({ settledMicros: used + micros }),
  );

  await found(
    tx.orm.public.BrandPeriod.where({ id: hold.periodId }).updateAll((current, { fns }) => ({
      reservedMicros: fns.subtract(current.reservedMicros, BigInt(freed)),
    })),
  );

  if (kind === "lesson" || hold.workKey.startsWith(toWorkKey("call", ""))) {
    await endHold(tx, { hold: charged, now });
  }

  const billed = await found(
    tx.orm.public.BrandPeriod.where({ id: period.id }).updateAll((current, { fns }) => ({
      settledMicros: fns.add(current.settledMicros, BigInt(amountMicros)),
    })),
  );

  await noteBill(tx, { limit, period: billed });
}

/**
 * A person finished a lesson, which ends what a company set aside for their first finish of it. The
 * company pays when that's what this was, in a run of its own: a repeat, a review, a second take or
 * a finish in another plan gives the money back instead. The line is keyed by the hold, so it names
 * nobody, and once a deleted account's hold names nobody either, a late retry finds nothing.
 */
export async function settleFinishedLesson(
  tx: TransactionClient,
  {
    finishedAt,
    isFirstEver,
    lessonId,
    organizationId,
    userId,
  }: {
    finishedAt: Date;
    isFirstEver: boolean;
    lessonId: string;
    /** The company whose plan the run was in. */
    organizationId: string | null;
    userId: string;
  },
): Promise<void> {
  const hold = await tx.orm.public.BrandHold.where({
    workKey: toWorkKey("finish", toFinishKey({ lessonId, userId })),
  })
    .select("id", "organizationId")
    .first();

  if (!hold) {
    return;
  }

  if (!isFirstEver || hold.organizationId !== organizationId) {
    await settleHoldInWrite(tx, hold.id);
    return;
  }

  await chargeHold(tx, {
    holdId: hold.id,
    kind: "lesson",
    lessonId,
    micros: FINISHED_LESSON_MICROS,
    occurredAt: finishedAt,
    sourceKey: hold.id,
  });
}
