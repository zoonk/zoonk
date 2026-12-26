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
import { lockAiCeiling } from "../../teams/money/_utils/ai-ceiling";
import { HOLD_LIFE_MS, type HoldWork, PERSON_DAY_STARTS, toWorkKey } from "./_utils/bill-amounts";
import { type BillTerms, readBillTerms } from "./_utils/bill-terms";
import { listHeld } from "./_utils/held";
import { lockBill } from "./_utils/lock-bill";
import { noteBill } from "./_utils/note-bill";
import { type Room, getCeilingRoom, getLimitRoom, openPeriod } from "./_utils/period";

export type HoldAsk = {
  id: string;
  micros: number;
  /** A practice is paid as it goes, unless it's one that's written or tested before anybody has it. */
  onceMade?: boolean;
  work: HoldWork;
};

/** What a company of Teams pays for once it's there. A company with a public page pays for each call. */
const MADE = new Set<HoldWork>(["goal", "lesson", "map", "outline", "system"]);

/**
 * What never got made is on nobody's bill, so the next try of the same work starts from nothing. Zero says that its
 * calls cost us something, and null that it never made one.
 */
const toEnded = (now: Date) => ({
  settledAt: now,
  settledMicros: sql`CASE WHEN ${tables.brandHolds.onceMade} THEN ${tables.brandHolds.settledMicros} * 0 ELSE ${tables.brandHolds.settledMicros} END`,
});

/** Gives back what work that ended without saying so still holds. */
export async function releaseStaleHolds(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const before = (work: HoldWork) => new Date(now.getTime() - HOLD_LIFE_MS[work]);

  await tx
    .update(tables.brandHolds)
    .set(toEnded(now))
    .where(
      matching.brandHolds({
        OR: [
          { createdAt: { lt: before("call") }, workKey: { like: `${toWorkKey("call", "")}%` } },
          { createdAt: { lt: before("finish") } },
          {
            NOT: { workKey: { like: `${toWorkKey("finish", "")}%` } },
            createdAt: { lt: before("lesson") },
          },
        ],
        organizationId,
        settledAt: { isNull: true },
      }),
    );
}

type Asked = Room & { micros: number };

/** Which of the two has no room for it. Their own limit first, since that one they can raise. */
function findStop({ micros, ...room }: Asked): "full" | "paused" | null {
  const [limit, ceiling] = [getLimitRoom(room), getCeilingRoom(room)];

  if (limit !== null && limit < BigInt(micros)) {
    return "full";
  }

  return ceiling !== null && ceiling < BigInt(micros) ? "paused" : null;
}

/** What a date asks for and what somebody began go on past both, until twice our own ceiling. */
function findLastStop({ micros, ...room }: Asked): "paused" | null {
  const left = getCeilingRoom(room, { last: true });
  return left !== null && left < BigInt(micros) ? "paused" : null;
}

/** What's set aside is read under the bill's lock. What died gives its part back before anything is refused for it. */
async function readRoom(
  tx: TransactionClient,
  { now, ...asked }: Pick<Asked, "micros" | "terms"> & { now: Date; period: BrandPeriod },
): Promise<Asked> {
  const { organizationId } = asked.period;
  const room = { ...asked, held: await listHeld(tx, [organizationId]) };

  if (!findStop(room)) {
    return room;
  }

  await releaseStaleHolds(tx, { now, organizationId });
  return { ...room, held: await listHeld(tx, [organizationId]) };
}

type HoldInput = {
  asks: readonly HoldAsk[];
  goalId?: string | null;
  lessonId?: string | null;
  /** A law or a date asks for it, so it starts on a full limit and is billed above it. */
  mustStart?: boolean;
  now: Date;
  organizationId: string;
  /** The least the bill must have room for, when that's more than the work itself. */
  roomMicros?: number;
  /** The work belongs to a lesson the company already admitted, so a full bill doesn't stop it. */
  started?: boolean;
  userId?: string | null;
};

/**
 * `full`: the company's limit has no room. `paused`: ours has none, until its first bill is paid. `personFull`:
 * this person started all they can today on its bill. `unpaid`: it has no open bill to put the work on.
 */
export type PlacedHolds =
  | { ids: string[]; status: "held" }
  | { status: "full" | "paused" | "personFull" | "unpaid" };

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

/** A ceiling that several companies share is read again once nobody else can take from it. */
async function readTermsToHold(tx: TransactionClient, organizationId: string): Promise<BillTerms> {
  const terms = await readBillTerms(tx, organizationId);
  const sharedBy = terms.ceiling?.openedById;

  if (!sharedBy) {
    return terms;
  }

  await lockAiCeiling(tx, sharedBy);
  return readBillTerms(tx, organizationId);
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
    mustStart = false,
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

  const period = await openPeriod(tx, { now, organizationId });
  const terms = await readTermsToHold(tx, organizationId);

  if (!period) {
    return { status: "unpaid" };
  }

  const micros = fresh.reduce((sum, ask) => sum + ask.micros, 0);

  const needed = Math.max(micros, roomMicros);

  const asked = await readRoom(tx, { micros: needed, now, period, terms });
  const stop = findStop(asked);

  const goesOn = started || mustStart;
  const refused = (goesOn ? null : stop) ?? findLastStop(asked);

  if (refused) {
    await noteBill(tx, { period, terms });
    return { status: refused };
  }

  // Until its first bill is paid, what goes on past a stop is set aside too, so many at once can't pass the last.
  const setsAside = !stop || terms.ceiling !== null;

  const created = await tx
    .insert(tables.brandHolds)
    .values(
      fresh.map((ask) => ({
        goalId,
        heldMicros: setsAside ? ask.micros : 0,
        lessonId,
        mustStart,
        onceMade: terms.product === "teams" && (ask.onceMade ?? MADE.has(ask.work)),
        organizationId,
        periodId: period.id,
        userId,
        workKey: toWorkKey(ask.work, ask.id),
      })),
    )
    .returning();

  await noteBill(tx, { period, terms });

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

/** Under its company's lock, as it is now. */
export async function lockHold(tx: TransactionClient, holdId: string): Promise<BrandHold> {
  const { organizationId } = foundRow(
    await tx.query.brandHolds.findFirst({
      columns: { organizationId: true },
      where: { id: holdId },
    }),
  );

  await lockBill(tx, organizationId);
  return foundRow(await tx.query.brandHolds.findFirst({ where: { id: holdId } }));
}

/** Under the bill's lock. */
export const changeHold = (
  tx: TransactionClient,
  {
    hold,
    values,
  }: { hold: BrandHold; values: Partial<Pick<BrandHold, "onceMade" | "settledMicros">> },
): Promise<BrandHold> =>
  tx
    .update(tables.brandHolds)
    .set(values)
    .where(eq(tables.brandHolds.id, hold.id))
    .returning()
    .then(foundRow);

export const spendHold = (
  tx: TransactionClient,
  { hold, micros }: { hold: BrandHold; micros: number },
): Promise<BrandHold> =>
  changeHold(tx, { hold, values: { settledMicros: (hold.settledMicros ?? 0) + micros } });

/** Under the bill's lock: `hold` ends, with what it didn't use given back, and all of it when nothing got made. */
export async function endHold(
  tx: TransactionClient,
  { hold, now }: { hold: BrandHold; now: Date },
): Promise<void> {
  await tx
    .update(tables.brandHolds)
    .set(toEnded(now))
    .where(matching.brandHolds({ id: hold.id, settledAt: { isNull: true } }));
}
