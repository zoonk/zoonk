import "server-only";
import {
  type BrandChargeKind,
  type BrandChargeWork,
  type BrandHold,
  type TransactionClient,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { FINISHED_LESSON_MICROS, toFinishKey, toWorkKey } from "./_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "./_utils/bill-terms";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { findNextPeriod } from "./_utils/period";
import { endHold, settleHoldInWrite } from "./holds";

/** The hold's own bill, or the same plan's next one when a renewal closed it while the work ran. */
async function findChargePeriod(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
) {
  const period = foundRow(await tx.query.brandPeriods.findFirst({ where: { id: hold.periodId } }));
  return period.closedAt ? findNextPeriod(tx, { now, period }) : period;
}

/** A company with a public page never pays past its limit: we absorb what admitted work goes over. */
function capToLimit({
  micros,
  settled,
  terms: { fixedMicros, limitMicros, product },
}: {
  micros: number;
  settled: bigint;
  terms: BillTerms;
}): number {
  if (limitMicros === null || product === "teams") {
    return micros;
  }

  const left = limitMicros - fixedMicros - settled;
  return left <= 0n ? 0 : Math.min(micros, Number(left));
}

const PRACTICES = ["call", "chat"] as const;

/** Null on the bill of a public page's company, which doesn't say. */
function toWork({ product }: BillTerms, { workKey }: BrandHold): BrandChargeWork | null {
  if (product === "brands") {
    return null;
  }

  const practice = PRACTICES.find((kind) => workKey.startsWith(toWorkKey("practice", kind)));

  if (practice) {
    return practice;
  }

  return workKey.startsWith(toWorkKey("call", "")) ? "help" : "newLesson";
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

  const terms = await readBillTerms(tx, organizationId);
  const amountMicros = capToLimit({ micros, settled: period.settledMicros, terms });

  const count =
    (
      await tx
        .insert(tables.brandCharges)
        .values([
          {
            amountMicros: BigInt(amountMicros),
            kind,
            lessonId: lessonId ?? hold.lessonId,
            occurredAt,
            organizationId,
            periodId: period.id,
            sourceKey,
            work: toWork(terms, hold),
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

  const billed = foundRow(
    await tx
      .update(tables.brandPeriods)
      .set({ settledMicros: sql`${tables.brandPeriods.settledMicros} + ${amountMicros}` })
      .where(eq(tables.brandPeriods.id, period.id))
      .returning(),
  );

  await noteBill(tx, { period: billed, terms });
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
