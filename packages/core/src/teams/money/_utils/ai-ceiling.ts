import "server-only";
import { type Filter, type TransactionClient, sql, sum, tables } from "@zoonk/db";
import { MICROS_PER_DOLLAR } from "../../../brands/billing/_utils/bill-amounts";
import { type Held, listHeld, sumHeld } from "../../../brands/billing/_utils/held";
import { matching } from "../../access/matching";
import { everyCompanyDb, systemDb } from "../../access/system-db";
import { findOpeners, listUnpaidOpened } from "./opened-by";

/**
 * The most a company's AI may cost, in dollars, until its first bill is paid. A card is saved with nothing charged,
 * so until then it proves only that it exists: an empty one could have courses written for a month, and a week
 * more while it fails, and we'd pay for them. It grows with the people who came in, who are harder to make up than
 * names on a list. Whoever needs more before that talks to us, and our team lifts it.
 *
 * One account can open several companies with one card, so the ones it opened share it.
 */
const CEILING_DOLLARS = 50;
const CEILING_DOLLARS_EACH = 2;

/** However many came in, since accounts can be made up too. */
const CEILING_DOLLARS_MOST = 500;

/**
 * What has a date and what somebody began go on past the ceiling, for anybody who came in and for lessons nobody
 * wrote yet, so they need an end too. Past this many times the ceiling nothing starts. What's on goes on.
 */
const LAST_TIMES = 2;

export type AiCeiling = {
  /**
   * The same as `micros`, of what even dated and begun work stops at. What an AI answered or charged us for that no
   * bill has is ours to pay, whatever became of its work, so it counts here.
   */
  lastMicros: bigint;
  /**
   * In dollars, as AI is counted: what's left of a shared one for this company, its own use and what's going on in it
   * included. Nobody who runs it learns what whoever opened it does in others.
   */
  micros: bigint;
  openedById: string | null;
  /** What's on the bill of each of its own months, by its id: on a card's last day the next one can have one open too. */
  used: ReadonlyMap<string, bigint>;
};

/** What's on the bill of every other month than the one somebody asks about, which they have as it is now. */
export function sumOtherMonths({ used }: AiCeiling, { id }: { id?: string }): bigint {
  return [...used].reduce((all, [month, micros]) => (month === id ? all : all + micros), 0n);
}

type Company = { aiCeilingEndedAt: Date | null; organizationId: string };

async function readCameIn(
  db: TransactionClient,
  { sharing, single }: { sharing: string[]; single: string[] },
) {
  const cameIn = {
    approvedAt: { isNotNull: true },
    leftOn: { isNull: true },
    userId: { isNotNull: true },
  } satisfies Filter<"teamsPeople">;

  const [counts, accounts] = await Promise.all([
    everyCompanyDb(db).$groups(
      tables.teamsPeople,
      { by: ["organizationId"] },
      matching.teamsPeople({ ...cameIn, organizationId: { in: single } }),
    ),
    sharing.length > 0
      ? everyCompanyDb(db).query.teamsPeople.findMany({
          columns: { organizationId: true, userId: true },
          where: { ...cameIn, organizationId: { in: [...sharing] } },
        })
      : [],
  ]);

  const byCompany = new Map(counts.map(({ count, organizationId }) => [organizationId, count]));

  /** Each account once, since whoever opened five companies is in all of them. */
  return (organizationIds: readonly string[]): number => {
    const [only = "", ...others] = organizationIds;

    const theirs = accounts.filter(({ organizationId }) =>
      organizationIds.includes(organizationId),
    );

    return others.length === 0
      ? (byCompany.get(only) ?? 0)
      : new Set(theirs.map(({ userId }) => userId)).size;
  };
}

const sumBilled = (months: readonly { settledMicros: bigint }[]): bigint =>
  months.reduce((all, { settledMicros }) => all + settledMicros, 0n);

type Cost = { answered: number; failed: number };

/** In dollars, what their calls cost us, by whether an AI answered. */
async function readCosts(
  db: TransactionClient,
  organizationIds: string[],
): Promise<Map<string | null, Cost>> {
  const sums = await db
    .select({
      dollars: sum(tables.aiCalls.costUsd).mapWith(Number),
      failed: tables.aiCalls.failed,
      organizationId: tables.aiCalls.payerOrganizationId,
    })
    .from(tables.aiCalls)
    .where(matching.aiCalls({ payerOrganizationId: { in: organizationIds } }))
    .groupBy(tables.aiCalls.payerOrganizationId, tables.aiCalls.failed);

  const byCompany = Map.groupBy(sums, ({ organizationId }) => organizationId);

  const add = (own: typeof sums, isFailed: boolean) =>
    own.reduce(
      (all, { dollars, failed }) => all + ((failed ?? false) === isFailed ? (dollars ?? 0) : 0),
      0,
    );

  return new Map(
    [...byCompany].map(([id, own]) => [id, { answered: add(own, false), failed: add(own, true) }]),
  );
}

/** What of it no line of a bill has, nor will have, once `covered` dollars of it do. */
function toOurs({ answered, covered, failed }: Cost & { covered: number }): bigint {
  return BigInt(Math.ceil((failed + Math.max(0, answered - covered)) * MICROS_PER_DOLLAR));
}

type Month = {
  settledMicros: bigint;
  subscription: { aiPriceMicros: number | null };
  subscriptionId: string;
};

/** In dollars, what we paid for the AI that's on their bills or waits for its work, each plan's at its own price. */
function sumCovered({ held, months }: { held: readonly Held[]; months: readonly Month[] }): number {
  const plans = Map.groupBy(months, ({ subscriptionId }) => subscriptionId);

  return [...plans].reduce((all, [id, own]) => {
    const waiting = held.filter(({ subscriptionId }) => subscriptionId === id);

    const charged = waiting.reduce(
      (total, { waitingMicros }) => total + waitingMicros,
      sumBilled(own),
    );

    // Without a price nothing of it was ever charged.
    const price = own[0]?.subscription.aiPriceMicros;
    return price ? all + Number(charged) / price : all;
  }, 0);
}

/**
 * Only companies that still have one, which nearly none does. It reads as many times for a hundred as for
 * one, since our Admin asks for all of them on every page.
 */
export async function readAiCeilings(
  db: TransactionClient,
  companies: readonly Company[],
): Promise<Map<string, AiCeiling>> {
  const ids = companies
    .filter(({ aiCeilingEndedAt }) => aiCeilingEndedAt === null)
    .map(({ organizationId }) => organizationId);

  if (ids.length === 0) {
    return new Map();
  }

  const openers = await findOpeners(db, ids);
  const opened = await listUnpaidOpened(db, [...new Set(openers.values())]);

  const others = new Map(
    ids.map((id) => [id, (opened.get(openers.get(id) ?? "") ?? []).filter((one) => one !== id)]),
  );

  const single = ids.filter((id) => others.get(id)?.length === 0);

  const sharing = [
    ...new Set([...others].flatMap(([id, more]) => (more.length > 0 ? [id, ...more] : []))),
  ];

  const [countCameIn, costs, held, months] = await Promise.all([
    readCameIn(db, { sharing, single }),
    readCosts(db, [...single, ...sharing]),
    listHeld(db, [...single, ...sharing]),
    db.query.brandPeriods.findMany({
      columns: { id: true, organizationId: true, settledMicros: true, subscriptionId: true },
      where: { organizationId: { in: [...single, ...sharing] } },
      with: { subscription: { columns: { aiPriceMicros: true } } },
    }),
  ]);

  const monthsOf = Map.groupBy(months, ({ organizationId }) => organizationId);
  const heldOf = Map.groupBy(held, ({ organizationId }) => organizationId);
  const billedOf = (id: string) => sumBilled(monthsOf.get(id) ?? []);

  /** Each call once: on a bill, waiting for its work to be there, or here. */
  const countOurs = (id: string): bigint =>
    toOurs({
      ...(costs.get(id) ?? { answered: 0, failed: 0 }),
      covered: sumCovered({ held: heldOf.get(id) ?? [], months: monthsOf.get(id) ?? [] }),
    });

  return new Map(
    ids.map((id) => {
      const shares = others.get(id) ?? [];

      const dollars = Math.min(
        CEILING_DOLLARS_MOST,
        CEILING_DOLLARS + CEILING_DOLLARS_EACH * countCameIn([id, ...shares]),
      );

      const usedByOthers = shares.reduce(
        (all, other) => all + billedOf(other) + sumHeld(heldOf.get(other) ?? []),
        0n,
      );

      const ours = [id, ...shares].reduce((all, one) => all + countOurs(one), 0n);

      const ceiling: AiCeiling = {
        lastMicros: BigInt(LAST_TIMES * dollars * MICROS_PER_DOLLAR) - usedByOthers - ours,
        micros: BigInt(dollars * MICROS_PER_DOLLAR) - usedByOthers,
        openedById: openers.get(id) ?? null,
        used: new Map((monthsOf.get(id) ?? []).map((month) => [month.id, month.settledMicros])),
      };

      return [id, ceiling] as const;
    }),
  );
}

const LOCK_NAMESPACE = 51_889;

/**
 * Held after the bill's lock, from before the ceiling is read until the hold is written: two companies that share
 * one each hold their own bill, and both could take the last of it.
 */
export async function lockAiCeiling(tx: TransactionClient, openedById: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${openedById}))::text`,
  );
}

/** Its first bill was paid, it signed a contract, or our team said so. It never comes back. */
export async function endAiCeiling(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<boolean> {
  const count =
    (
      await systemDb(tx, organizationId)
        .update(tables.teamsCompanies)
        .set({ aiCeilingEndedAt: now })
        .where(matching.teamsCompanies({ aiCeilingEndedAt: { isNull: true } }))
    ).rowCount ?? 0;

  return count > 0;
}
