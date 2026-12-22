import "server-only";
import {
  type BrandChargeKind,
  type BrandHold,
  type LearningEvent,
  type TransactionClient,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import {
  FINISHED_LESSON_MICROS,
  SUBSCRIPTION_MICROS,
  toFinishKey,
  toWorkKey,
} from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { openPeriod, readLimit } from "./_utils/period";
import { endHold } from "./holds";

/** The hold's own bill, or the one open now when a renewal closed it while the work ran. */
async function findChargePeriod(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
) {
  const own = await tx.brandPeriod.findUniqueOrThrow({ where: { id: hold.periodId } });
  return own.closedAt ? openPeriod(tx, { now, organizationId: hold.organizationId }) : own;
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
  goalId?: string | null;
  holdId: string;
  kind: BrandChargeKind;
  lessonId?: string | null;
  micros: number;
  occurredAt: Date;
  sourceKey: string;
  userId?: string | null;
};

/**
 * Adds one line to the bill of the company whose hold admitted the work, in the write that records
 * the work. `sourceKey` makes a repeat add nothing. Work that outlived the company's last bill is
 * ours.
 */
export async function chargeHold(
  tx: TransactionClient,
  { goalId, holdId, kind, lessonId, micros, occurredAt, sourceKey, userId }: ChargeInput,
): Promise<void> {
  const { organizationId } = await tx.brandHold.findUniqueOrThrow({
    select: { organizationId: true },
    where: { id: holdId },
  });

  await lockBill(tx, organizationId);

  const now = new Date();
  const hold = await tx.brandHold.findUniqueOrThrow({ where: { id: holdId } });
  const period = await findChargePeriod(tx, { hold, now });

  if (!period) {
    reportFailure("A company's work ended after its last bill, so Zoonk pays for it", {
      tags: { "brand.hold": hold.id },
    });

    await endHold(tx, { hold, now });
    return;
  }

  const limit = await readLimit(tx, organizationId);
  const amountMicros = capToLimit({ limit, micros, settled: period.settledMicros });

  const { count } = await tx.brandCharge.createMany({
    data: [
      {
        amountMicros,
        goalId: goalId ?? hold.goalId,
        kind,
        lessonId: lessonId ?? hold.lessonId,
        occurredAt,
        organizationId,
        periodId: period.id,
        sourceKey,
        userId: userId ?? hold.userId,
      },
    ],
    skipDuplicates: true,
  });

  if (count === 0) {
    return;
  }

  const used = hold.settledMicros ?? 0;
  const freed = hold.settledAt ? 0 : Math.min(micros, Math.max(0, hold.heldMicros - used));

  const charged = await tx.brandHold.update({
    data: { settledMicros: used + micros },
    where: { id: hold.id },
  });

  await tx.brandPeriod.update({
    data: { reservedMicros: { decrement: freed } },
    where: { id: hold.periodId },
  });

  if (kind === "lesson" || hold.workKey.startsWith(toWorkKey("call", ""))) {
    await endHold(tx, { hold: charged, now });
  }

  const billed = await tx.brandPeriod.update({
    data: { settledMicros: { increment: amountMicros } },
    where: { id: period.id },
  });

  await noteBill(tx, { limit, period: billed });
}

/**
 * One lesson a person finished for the first time ever, when a company admitted their start. A
 * repeat, a review and a second take cost nothing.
 */
export async function chargeFinishedLesson(
  tx: TransactionClient,
  {
    finishedAt,
    isReview,
    lessonId,
    run,
  }: {
    finishedAt: Date;
    isReview: boolean;
    lessonId: string;
    run: Pick<LearningEvent, "goalId" | "userId">;
  },
): Promise<void> {
  if (isReview) {
    return;
  }

  const { goalId, userId } = run;
  const sourceKey = toFinishKey({ lessonId, userId });

  const hold = await tx.brandHold.findUnique({
    select: { id: true },
    where: { workKey: toWorkKey("finish", sourceKey) },
  });

  if (hold) {
    await chargeHold(tx, {
      goalId,
      holdId: hold.id,
      kind: "lesson",
      lessonId,
      micros: FINISHED_LESSON_MICROS,
      occurredAt: finishedAt,
      sourceKey,
      userId,
    });
  }
}
