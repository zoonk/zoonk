import "server-only";
import { randomUUID } from "node:crypto";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import {
  type BrandChargeKind,
  type BrandChargeWork,
  type BrandHold,
  type BrandPeriod,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { isSaidAgain } from "../../teams/languages/language-pair";
import {
  FINISHED_LESSON_MICROS,
  MICROS_PER_CENT,
  PERSON_DAY_FINISHES,
  toFinishKey,
  toWorkKey,
} from "./_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "./_utils/bill-terms";
import { noteBill } from "./_utils/note-bill";
import { findNextPeriod, getLimitInDollars, openPeriod } from "./_utils/period";
import { changeHold, endHold, findRoom, lockHold, spendHold } from "./holds";

/** The hold's own bill, or the same plan's next one when it went on into another month while the work ran. */
async function findChargePeriod(
  tx: TransactionClient,
  { hold, now, terms }: { hold: BrandHold; now: Date; terms: BillTerms },
) {
  const period = foundRow(await tx.query.brandPeriods.findFirst({ where: { id: hold.periodId } }));

  // A month of Teams can be over before our job closes it.
  return period.closedAt || terms.product === "teams"
    ? findNextPeriod(tx, { now, period })
    : period;
}

const MOST_TIMES_THE_PRICE = 2;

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

const isLesson = ({ workKey }: BrandHold) => workKey.startsWith(toWorkKey("lesson", ""));

/**
 * We say "about" a price before a lesson is written, once, in the company's own currency, and it never costs more than
 * twice that, however many drafts it took. Rounded down, so a part of a cent never adds one to a bill.
 */
async function capToLesson(
  tx: TransactionClient,
  {
    hold,
    micros,
    terms: { currency, product },
    usdRate,
  }: { hold: BrandHold; micros: number; terms: BillTerms; usdRate: BrandPeriod["usdRate"] },
): Promise<number> {
  if (product !== "teams" || !isLesson(hold)) {
    return micros;
  }

  const said = BILL_CURRENCIES.find((code) => code === currency);
  const { lessonId, organizationId } = hold;
  const isTranslation = lessonId && (await isSaidAgain(tx, { lessonId, organizationId }));
  const price = TEAM_PRICES[said ?? "usd"];
  const cents = (isTranslation ? price.translation : price.lesson) * MOST_TIMES_THE_PRICE;

  const most = getLimitInDollars({
    limitMicros: BigInt(cents * MICROS_PER_CENT),
    usdRate: said ? usdRate : null,
  });

  return Math.min(micros, Number(most));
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

/** Under the bill's lock, once its line is written: the month's sum grows and its owners hear of it. */
async function addToBill(
  tx: TransactionClient,
  { micros, periodId, terms }: { micros: number; periodId: string; terms: BillTerms },
): Promise<void> {
  const period = foundRow(
    await tx
      .update(tables.brandPeriods)
      .set({ settledMicros: sql`${tables.brandPeriods.settledMicros} + ${micros}` })
      .where(eq(tables.brandPeriods.id, periodId))
      .returning(),
  );

  await noteBill(tx, { period, terms });
}

type Line = {
  kind: BrandChargeKind;
  lessonId?: string | null;
  micros: number;
  occurredAt: Date;
  sourceKey: string;
};

/** Under the bill's lock: one line, once however often it's asked, and what the hold gives back for it. */
async function addLine(
  tx: TransactionClient,
  { hold, lessonId, micros: used, ...line }: Line & { hold: BrandHold },
): Promise<void> {
  const { organizationId } = hold;
  const now = new Date();
  const terms = await readBillTerms(tx, organizationId);

  // A lesson is charged once, when it's settled. What's made for it after that is ours.
  if (terms.product === "teams" && isLesson(hold) && hold.settledAt) {
    return;
  }

  const period = await findChargePeriod(tx, { hold, now, terms });

  if (!period) {
    reportFailure("A company's work ended after its last bill, so Zoonk pays for it", {
      tags: { "brand.hold": hold.id },
    });

    return;
  }

  const micros = await capToLesson(tx, { hold, micros: used, terms, usdRate: period.usdRate });
  const amountMicros = capToLimit({ micros, settled: period.settledMicros, terms });

  const count =
    (
      await tx
        .insert(tables.brandCharges)
        .values([
          {
            ...line,
            amountMicros: BigInt(amountMicros),
            lessonId: lessonId ?? hold.lessonId,
            organizationId,
            periodId: period.id,
            work: toWork(terms, hold),
          },
        ])
        .onConflictDoNothing()
    ).rowCount ?? 0;

  if (count === 0) {
    return;
  }

  const charged = await spendHold(tx, { hold, micros });

  if (line.kind === "lesson" || hold.workKey.startsWith(toWorkKey("call", ""))) {
    await endHold(tx, { hold: charged, now });
  }

  await addToBill(tx, { micros: amountMicros, periodId: period.id, terms });
}

/**
 * Adds one line to the bill of the company whose hold admitted the work, in the write that records
 * the work. `sourceKey` makes a repeat add nothing. Work that outlived its plan's last bill is ours. While the hold
 * waits for its work, the line waits with it (`payOnceMade`).
 */
export async function chargeHold(
  tx: TransactionClient,
  { holdId, ...line }: Line & { holdId: string },
): Promise<void> {
  const hold = await lockHold(tx, holdId);

  await (hold.onceMade
    ? spendHold(tx, { hold, micros: line.micros })
    : addLine(tx, { ...line, hold }));
}

/**
 * The work is there, so what its calls cost goes on the bill in one line, and any call after it as it comes. It can go
 * on after this, as a practice does once its scene is written. Nothing happens for work that's paid as it goes.
 */
export async function payOnceMade(tx: TransactionClient, holdId: string): Promise<void> {
  const waiting = await lockHold(tx, holdId);

  if (!waiting.onceMade) {
    return;
  }

  const micros = waiting.settledMicros ?? 0;

  const hold = await changeHold(tx, {
    hold: waiting,
    values: { onceMade: false, settledMicros: null },
  });

  if (micros > 0) {
    await addLine(tx, {
      hold,
      kind: "ai",
      micros,
      occurredAt: new Date(),
      sourceKey: `made:${hold.id}`,
    });
  }
}

/**
 * The work ended, whether it wrote anything or never ran, and `isMade` when what was asked is there. Without it,
 * nothing that waited is paid. Later calls of its own still count.
 */
export async function settleHoldInWrite(
  tx: TransactionClient,
  holdId: string,
  { isMade = false }: { isMade?: boolean } = {},
): Promise<void> {
  const found = await tx.query.brandHolds.findFirst({
    columns: { onceMade: true, settledAt: true },
    where: { id: holdId },
  });

  const isPaid = isMade && found?.onceMade;

  if (!found || (found.settledAt && !isPaid)) {
    return;
  }

  if (isPaid) {
    await payOnceMade(tx, holdId);
  }

  await endHold(tx, { hold: await lockHold(tx, holdId), now: new Date() });
}

export async function settleHold(holdId: string, outcome?: { isMade?: boolean }): Promise<void> {
  await db.transaction((tx) => settleHoldInWrite(tx, holdId, outcome));
}

/** Ends one that no call was made on. Any other is its run's to settle, or ends within a day once that run is dead. */
export async function giveBackUnused(holdId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const hold = await lockHold(tx, holdId);

    if (hold.settledMicros === null) {
      await endHold(tx, { hold, now: new Date() });
    }
  });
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
  const period = await openPeriod(tx, { now, organizationId });

  if (!period || (await hasFinishedEnough(tx, { now, organizationId, userId }))) {
    return false;
  }

  const micros = FINISHED_LESSON_MICROS;
  const { isFull, terms } = await findRoom(tx, { micros, now, organizationId, period });

  if (isFull) {
    await noteBill(tx, { period, terms });
    return false;
  }

  await tx
    .insert(tables.brandCharges)
    .values({
      amountMicros: BigInt(micros),
      kind: "lesson",
      lessonId,
      occurredAt: now,
      organizationId,
      periodId: period.id,
      sourceKey: randomUUID(),
    });

  await addToBill(tx, { micros, periodId: period.id, terms });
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
