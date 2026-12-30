import "server-only";
import { randomUUID } from "node:crypto";
import {
  type BrandChargeKind,
  type BrandHold,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import {
  FINISHED_LESSON_MICROS,
  PERSON_DAY_FINISHES,
  SUBSCRIPTION_MICROS,
  toFinishKey,
  toWorkKey,
} from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { findNextPeriod, openPeriod, readLimit } from "./_utils/period";
import { endHold, findRoom, settleHoldInWrite } from "./holds";

/** The hold's own bill, or the same plan's next one when a renewal closed it while the work ran. */
async function findChargePeriod(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
) {
  const period = foundRow(await tx.query.brandPeriods.findFirst({ where: { id: hold.periodId } }));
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

/** Under the bill's lock, once its line is written: the month's sum grows and its owners hear of it. */
async function addToBill(
  tx: TransactionClient,
  { limit, micros, periodId }: { limit: bigint | null; micros: number; periodId: string },
): Promise<void> {
  const period = foundRow(
    await tx
      .update(tables.brandPeriods)
      .set({ settledMicros: sql`${tables.brandPeriods.settledMicros} + ${micros}` })
      .where(eq(tables.brandPeriods.id, periodId))
      .returning(),
  );

  await noteBill(tx, { limit, period });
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
  const { organizationId } = foundRow(
    await tx.query.brandHolds.findFirst({
      columns: { organizationId: true },
      where: { id: holdId },
    }),
  );

  await lockBill(tx, organizationId);

  const now = new Date();
  const hold = foundRow(await tx.query.brandHolds.findFirst({ where: { id: holdId } }));
  const period = await findChargePeriod(tx, { hold, now });

  if (!period) {
    reportFailure("A company's work ended after its last bill, so Zoonk pays for it", {
      tags: { "brand.hold": hold.id },
    });

    return;
  }

  const limit = await readLimit(tx, organizationId);
  const amountMicros = capToLimit({ limit, micros, settled: period.settledMicros });

  const count =
    (
      await tx
        .insert(tables.brandCharges)
        .values([
          {
            amountMicros,
            kind,
            lessonId: lessonId ?? hold.lessonId,
            occurredAt,
            organizationId,
            periodId: period.id,
            sourceKey,
          },
        ])
        .onConflictDoNothing()
    ).rowCount ?? 0;

  if (count === 0) {
    return;
  }

  const used = hold.settledMicros ?? 0;
  const freed = hold.settledAt ? 0 : Math.min(micros, Math.max(0, hold.heldMicros - used));

  const charged = foundRow(
    await tx
      .update(tables.brandHolds)
      .set({ settledMicros: used + micros })
      .where(eq(tables.brandHolds.id, hold.id))
      .returning(),
  );

  foundRow(
    await tx
      .update(tables.brandPeriods)
      .set({ reservedMicros: sql`${tables.brandPeriods.reservedMicros} - ${freed}` })
      .where(eq(tables.brandPeriods.id, hold.periodId))
      .returning({ id: tables.brandPeriods.id }),
  );

  if (kind === "lesson" || hold.workKey.startsWith(toWorkKey("call", ""))) {
    await endHold(tx, { hold: charged, now });
  }

  await addToBill(tx, { limit, micros: amountMicros, periodId: period.id });
}

/** Counted under the bill's lock, so lessons finished at once can't pass it together. */
async function hasFinishedEnough(
  tx: TransactionClient,
  { now, organizationId, userId }: { now: Date; organizationId: string; userId: string },
): Promise<boolean> {
  const billed = await tx.$count(
    tables.brandFinishes,
    matching.brandFinishes({
      billed: true,
      finishedAt: { gte: getUsagePeriodStarts(now).day },
      organizationId,
      userId,
    }),
  );

  return billed >= PERSON_DAY_FINISHES;
}

/**
 * Under the bill's lock, in the write that saves a named person's first finish of a lesson on the
 * company's page. Nothing was held when they opened it, so it's billed only while the plan is live
 * and the month has room for all of it. False when the company doesn't pay, now or later. The line's
 * key is made up, so the bill names nobody.
 */
export async function billPageFinish(
  tx: TransactionClient,
  {
    lessonId,
    now,
    organizationId,
    userId,
  }: { lessonId: string; now: Date; organizationId: string; userId: string },
): Promise<boolean> {
  const opened = await openPeriod(tx, { now, organizationId });

  if (!opened || (await hasFinishedEnough(tx, { now, organizationId, userId }))) {
    return false;
  }

  const limit = await readLimit(tx, organizationId);

  const { isFull, period } = await findRoom(tx, {
    limit,
    micros: FINISHED_LESSON_MICROS,
    now,
    period: opened,
  });

  if (isFull) {
    await noteBill(tx, { limit, period });
    return false;
  }

  await tx
    .insert(tables.brandCharges)
    .values({
      amountMicros: FINISHED_LESSON_MICROS,
      kind: "lesson",
      lessonId,
      occurredAt: now,
      organizationId,
      periodId: period.id,
      sourceKey: randomUUID(),
    });

  await addToBill(tx, { limit, micros: FINISHED_LESSON_MICROS, periodId: period.id });
  return true;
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
  const hold = await tx.query.brandHolds.findFirst({
    columns: { id: true, organizationId: true },
    where: { workKey: toWorkKey("finish", toFinishKey({ lessonId, userId })) },
  });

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
