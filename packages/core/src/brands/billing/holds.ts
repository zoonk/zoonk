import "server-only";
import {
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
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import {
  HOLD_LIFE_MS,
  type HoldWork,
  MICROS_PER_DOLLAR,
  PERSON_DAY_STARTS,
  toRewriteWork,
  toWorkKey,
} from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { getRoom, openPeriod, readAiPrice, readLimit } from "./_utils/period";

/** What the work is expected to cost us, or an amount the company pays as it is. */
export type HoldAmount = { costMicros: number } | { micros: number };

export type HoldAsk = HoldAmount & { id: string; work: HoldWork };

/** What the work may still take of what was set aside for it. */
export function getHeldLeft(
  hold: Pick<BrandHold, "heldMicros" | "settledAt" | "settledMicros">,
): number {
  return hold.settledAt ? 0 : Math.max(0, hold.heldMicros - (hold.settledMicros ?? 0));
}

/**
 * Gives back what work that ended without saying so still holds. An approved rewrite keeps its hold:
 * an open one is what has the hourly run start it again (`listRewritesToStart`).
 */
export async function releaseStaleHolds(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod> {
  const before = (work: HoldWork) => new Date(now.getTime() - HOLD_LIFE_MS[work]);

  const stale = await tx.query.brandHolds.findMany({
    where: {
      NOT: { workKey: { like: `${toWorkKey("system", toRewriteWork(""))}%` } },
      OR: [
        { createdAt: { lt: before("call") }, workKey: { like: `${toWorkKey("call", "")}%` } },
        { createdAt: { lt: before("finish") } },
        {
          NOT: { workKey: { like: `${toWorkKey("finish", "")}%` } },
          createdAt: { lt: before("lesson") },
        },
      ],
      periodId: period.id,
      settledAt: { isNull: true },
    },
  });

  if (stale.length === 0) {
    return period;
  }

  await tx
    .update(tables.brandHolds)
    .set({ settledAt: now })
    .where(matching.brandHolds({ id: { in: stale.map(({ id }) => id) } }));

  return tx
    .update(tables.brandPeriods)
    .set({
      reservedMicros: sql`${tables.brandPeriods.reservedMicros} - ${stale.reduce((sum, hold) => sum + getHeldLeft(hold), 0)}`,
    })
    .where(eq(tables.brandPeriods.id, period.id))
    .returning()
    .then(foundRow);
}

function fits({
  limit,
  micros,
  period,
}: {
  limit: bigint | null;
  micros: number;
  period: BrandPeriod;
}): boolean {
  const room = getRoom({ limit, period });
  return room === null || room >= BigInt(micros);
}

/** Whether the month still has `micros` to spend, once work that ended gave back what it held. */
export async function findRoom(
  tx: TransactionClient,
  {
    micros,
    now,
    ...bill
  }: { limit: bigint | null; micros: number; now: Date; period: BrandPeriod },
): Promise<{ isFull: boolean; period: BrandPeriod }> {
  if (fits({ ...bill, micros })) {
    return { isFull: false, period: bill.period };
  }

  const period = await releaseStaleHolds(tx, { now, period: bill.period });
  return { isFull: !fits({ limit: bill.limit, micros, period }), period };
}

type HoldInput = {
  asks: readonly HoldAsk[];
  goalId?: string | null;
  lessonId?: string | null;
  now: Date;
  organizationId: string;
  /** The least the bill must have room for, when that's more than the work itself. */
  roomMicros?: number;
  /** The work belongs to a lesson the company already admitted, so a full bill doesn't stop it. */
  started?: boolean;
  userId?: string | null;
};

/**
 * `full`: the company's limit has no room. `personFull`: this person started all they can today on
 * its bill. `unpaid`: it has no open bill to put the work on, or no AI
 * price yet.
 */
export type PlacedHolds =
  | { ids: string[]; status: "held" }
  | { status: "full" | "personFull" | "unpaid" };

/** Under the bill's lock, so starts at once can't pass it together. */
async function isPersonFull(
  tx: TransactionClient,
  {
    fresh,
    now,
    organizationId,
    userId,
  }: Pick<HoldInput, "now" | "organizationId"> & { fresh: readonly HoldAsk[]; userId: string },
): Promise<boolean> {
  const works = (["goal", "lesson"] as const).filter((work) =>
    fresh.some((ask) => ask.work === work),
  );

  const full = await Promise.all(
    works.map(async (work) => {
      const started = await tx.$count(
        tables.brandHolds,
        matching.brandHolds({
          createdAt: { gte: getUsagePeriodStarts(now).day },
          organizationId,
          userId,
          workKey: { like: `${toWorkKey(work, "")}%` },
        }),
      );

      const asked = fresh.filter((ask) => ask.work === work).length;
      return started + asked > PERSON_DAY_STARTS[work];
    }),
  );

  return full.includes(true);
}

/**
 * Holds money for work about to start, all or none, in the write that admits it. A repeat gets the
 * same holds.
 */
export async function placeHolds(
  tx: TransactionClient,
  {
    asks,
    goalId,
    lessonId,
    now,
    organizationId,
    roomMicros = 0,
    started = false,
    userId,
  }: HoldInput,
): Promise<PlacedHolds> {
  await lockBill(tx, organizationId);

  const keys = asks.map(({ id, work }) => toWorkKey(work, id));
  const existing = await tx.query.brandHolds.findMany({ where: { workKey: { in: [...keys] } } });

  if (existing.some((hold) => hold.organizationId !== organizationId)) {
    return { status: "unpaid" };
  }

  const idByKey = new Map(existing.map((hold) => [hold.workKey, hold.id]));
  const fresh = asks.filter(({ id, work }) => !idByKey.has(toWorkKey(work, id)));

  if (fresh.length === 0) {
    return { ids: keys.flatMap((key) => idByKey.get(key) ?? []), status: "held" };
  }

  if (userId && (await isPersonFull(tx, { fresh, now, organizationId, userId }))) {
    return { status: "personFull" };
  }

  const opened = await openPeriod(tx, { now, organizationId });
  const limit = await readLimit(tx, organizationId);
  const aiPriceMicros = opened && (await readAiPrice(tx, opened));

  if (!opened || aiPriceMicros === null) {
    return { status: "unpaid" };
  }

  const priced = fresh.map((ask) => ({
    micros:
      "micros" in ask
        ? ask.micros
        : Math.ceil((ask.costMicros * aiPriceMicros) / MICROS_PER_DOLLAR),
    workKey: toWorkKey(ask.work, ask.id),
  }));

  const micros = priced.reduce((sum, ask) => sum + ask.micros, 0);

  const { isFull, period } = await findRoom(tx, {
    limit,
    micros: Math.max(micros, roomMicros),
    now,
    period: opened,
  });

  if (isFull && !started) {
    await noteBill(tx, { limit, period });
    return { status: "full" };
  }

  const created = await tx
    .insert(tables.brandHolds)
    .values(
      priced.map((ask) => ({
        goalId,
        heldMicros: isFull ? 0 : ask.micros,
        lessonId,
        organizationId,
        periodId: period.id,
        userId,
        workKey: ask.workKey,
      })),
    )
    .returning();

  const reserved = foundRow(
    await tx
      .update(tables.brandPeriods)
      .set({ reservedMicros: sql`${tables.brandPeriods.reservedMicros} + ${isFull ? 0 : micros}` })
      .where(eq(tables.brandPeriods.id, period.id))
      .returning(),
  );

  await noteBill(tx, { limit, period: reserved });

  const all = new Map([...idByKey, ...created.map((hold) => [hold.workKey, hold.id] as const)]);
  return { ids: keys.flatMap((key) => all.get(key) ?? []), status: "held" };
}

export function findHold({
  db: client = db,
  id,
  work,
}: {
  db?: TransactionClient;
  id: string;
  work: HoldWork;
}): Promise<BrandHold | null> {
  return client.query.brandHolds
    .findFirst({ where: { workKey: toWorkKey(work, id) } })
    .then((row) => row ?? null);
}

/** Under the bill's lock: `hold` ends, with what it didn't use given back. */
export async function endHold(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
): Promise<void> {
  const count =
    (
      await tx
        .update(tables.brandHolds)
        .set({ settledAt: now })
        .where(matching.brandHolds({ id: hold.id, settledAt: { isNull: true } }))
    ).rowCount ?? 0;

  if (count > 0) {
    foundRow(
      await tx
        .update(tables.brandPeriods)
        .set({ reservedMicros: sql`${tables.brandPeriods.reservedMicros} - ${getHeldLeft(hold)}` })
        .where(eq(tables.brandPeriods.id, hold.periodId))
        .returning({ id: tables.brandPeriods.id }),
    );
  }
}

/** The work ended, whether it wrote anything or never ran. Later calls of its own still count. */
export async function settleHoldInWrite(tx: TransactionClient, holdId: string): Promise<void> {
  const found = await tx.query.brandHolds.findFirst({
    columns: { organizationId: true, settledAt: true },
    where: { id: holdId },
  });

  if (!found || found.settledAt) {
    return;
  }

  await lockBill(tx, found.organizationId);
  const hold = foundRow(await tx.query.brandHolds.findFirst({ where: { id: holdId } }));
  await endHold(tx, { hold, now: new Date() });
}

export async function settleHold(holdId: string): Promise<void> {
  await db.transaction((tx) => settleHoldInWrite(tx, holdId));
}
