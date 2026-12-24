import "server-only";
import {
  type BrandHold,
  type BrandPeriod,
  type Filter,
  type TransactionClient,
  and,
  countRows,
  found,
  likePattern,
  not,
  or,
  prisma,
} from "@zoonk/db";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { HOLD_LIFE_MS, type HoldWork, PERSON_DAY_STARTS, toWorkKey } from "./_utils/bill-amounts";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { getRoom, openPeriod, readLimit } from "./_utils/period";

export type HoldAsk = { id: string; micros: number; work: HoldWork };

/** What the work may still take of what was set aside for it. */
export function getHeldLeft(
  hold: Pick<BrandHold, "heldMicros" | "settledAt" | "settledMicros">,
): number {
  return hold.settledAt ? 0 : Math.max(0, hold.heldMicros - (hold.settledMicros ?? 0));
}

function isWork(row: Parameters<Filter<"BrandHold">>[0], work: HoldWork) {
  return row.workKey.like(likePattern.startsWith(toWorkKey(work, "")));
}

/** Gives back what work that ended without saying so still holds. */
export async function releaseStaleHolds(
  tx: TransactionClient,
  { now, period }: { now: Date; period: BrandPeriod },
): Promise<BrandPeriod> {
  const before = (work: HoldWork) => new Date(now.getTime() - HOLD_LIFE_MS[work]);

  const stale = await tx.orm.public.BrandHold.where((row) =>
    and(
      or(
        and(row.createdAt.lt(before("call")), isWork(row, "call")),
        row.createdAt.lt(before("finish")),
        and(not(isWork(row, "finish")), row.createdAt.lt(before("lesson"))),
      ),
      row.periodId.eq(period.id),
      row.settledAt.isNull(),
    ),
  ).all();

  if (stale.length === 0) {
    return period;
  }

  await tx.orm.public.BrandHold.where((row) => row.id.in(stale.map(({ id }) => id))).updateAndCount(
    { settledAt: now },
  );

  return found(
    tx.orm.public.BrandPeriod.where({ id: period.id }).updateAll((current, { fns }) => ({
      reservedMicros: fns.subtract(
        current.reservedMicros,
        BigInt(stale.reduce((sum, hold) => sum + getHeldLeft(hold), 0)),
      ),
    })),
  );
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
 * its bill. `unpaid`: it has no open bill to put the work on.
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
      const started = await countRows(
        tx.orm.public.BrandHold.where((row) =>
          and(
            row.createdAt.gte(getUsagePeriodStarts(now).day),
            row.organizationId.eq(organizationId),
            row.userId.eq(userId),
            row.workKey.like(likePattern.startsWith(toWorkKey(work, ""))),
          ),
        ),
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
  const existing = await tx.orm.public.BrandHold.where((row) => row.workKey.in(keys)).all();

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

  if (!opened) {
    return { status: "unpaid" };
  }

  const micros = fresh.reduce((sum, ask) => sum + ask.micros, 0);

  const needed = Math.max(micros, roomMicros);

  const period = fits({ limit, micros: needed, period: opened })
    ? opened
    : await releaseStaleHolds(tx, { now, period: opened });

  const isFull = !fits({ limit, micros: needed, period });

  if (isFull && !started) {
    await noteBill(tx, { limit, period });
    return { status: "full" };
  }

  const created = await tx.orm.public.BrandHold.createAll(
    fresh.map((ask) => ({
      goalId,
      heldMicros: isFull ? 0 : ask.micros,
      lessonId,
      organizationId,
      periodId: period.id,
      userId,
      workKey: toWorkKey(ask.work, ask.id),
    })),
  );

  const reserved = await found(
    tx.orm.public.BrandPeriod.where({ id: period.id }).updateAll((current, { fns }) => ({
      reservedMicros: fns.add(current.reservedMicros, BigInt(isFull ? 0 : micros)),
    })),
  );

  await noteBill(tx, { limit, period: reserved });

  const all = new Map([...idByKey, ...created.map((hold) => [hold.workKey, hold.id] as const)]);
  return { ids: keys.flatMap((key) => all.get(key) ?? []), status: "held" };
}

export function findHold({
  db = prisma,
  id,
  work,
}: {
  db?: TransactionClient;
  id: string;
  work: HoldWork;
}): Promise<BrandHold | null> {
  return db.orm.public.BrandHold.where({ workKey: toWorkKey(work, id) }).first();
}

/** Under the bill's lock: `hold` ends, with what it didn't use given back. */
export async function endHold(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
): Promise<void> {
  const count = await tx.orm.public.BrandHold.where({
    id: hold.id,
    settledAt: null,
  }).updateAndCount({ settledAt: now });

  if (count > 0) {
    await found(
      tx.orm.public.BrandPeriod.where({ id: hold.periodId }).updateAll((current, { fns }) => ({
        reservedMicros: fns.subtract(current.reservedMicros, BigInt(getHeldLeft(hold))),
      })),
    );
  }
}

/** The work ended, whether it wrote anything or never ran. Later calls of its own still count. */
export async function settleHoldInWrite(tx: TransactionClient, holdId: string): Promise<void> {
  const placed = await tx.orm.public.BrandHold.where({ id: holdId })
    .select("organizationId", "settledAt")
    .first();

  if (!placed || placed.settledAt) {
    return;
  }

  await lockBill(tx, placed.organizationId);
  const hold = await tx.orm.public.BrandHold.where({ id: holdId }).firstOrThrow();
  await endHold(tx, { hold, now: new Date() });
}

export async function settleHold(holdId: string): Promise<void> {
  await prisma.transaction((tx) => settleHoldInWrite(tx, holdId));
}
