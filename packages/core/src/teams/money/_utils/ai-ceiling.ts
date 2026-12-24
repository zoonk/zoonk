import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MICROS_PER_DOLLAR } from "../../../brands/billing/_utils/bill-amounts";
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

export type AiCeiling = {
  /**
   * In dollars, as AI is counted: what's left of a shared one for this company, its own use included. Nobody who
   * runs it learns what whoever opened it does in others.
   */
  micros: bigint;
  /** Whoever opened it. Null when our team did. */
  openedById: string | null;
  /** What its months before the last one used. None of them was paid either. */
  usedBefore: bigint;
};

type Company = { aiCeilingEndedAt: Date | null; organizationId: string };

/** How many came in to each company, and who came in to the ones that share a ceiling. */
async function readCameIn(
  db: TransactionClient,
  { sharing, single }: { sharing: string[]; single: string[] },
) {
  const cameIn = { approvedAt: { not: null }, leftOn: null, userId: { not: null } };

  const [counts, accounts] = await Promise.all([
    everyCompanyDb(db).teamsPerson.groupBy({
      _count: { id: true },
      by: ["organizationId"],
      where: { ...cameIn, organizationId: { in: single } },
    }),
    sharing.length > 0
      ? everyCompanyDb(db).teamsPerson.findMany({
          select: { organizationId: true, userId: true },
          where: { ...cameIn, organizationId: { in: sharing } },
        })
      : [],
  ]);

  const byCompany = new Map(
    counts.map(({ _count, organizationId }) => [organizationId, _count.id]),
  );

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

type Used = { reservedMicros: bigint; settledMicros: bigint };

function sumUsed(months: readonly Used[]): bigint {
  return months.reduce(
    (sum, { reservedMicros, settledMicros }) => sum + reservedMicros + settledMicros,
    0n,
  );
}

/**
 * The ceiling of each company that still has one, which nearly none does. It reads as many times for a hundred as
 * for one, since our Admin asks for all of them on every page.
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

  const [countCameIn, months] = await Promise.all([
    readCameIn(db, { sharing, single }),
    db.brandPeriod.findMany({
      orderBy: { startsAt: "desc" },
      select: { organizationId: true, reservedMicros: true, settledMicros: true },
      where: { organizationId: { in: [...single, ...sharing] } },
    }),
  ]);

  const monthsOf = Map.groupBy(months, ({ organizationId }) => organizationId);

  return new Map(
    ids.map((id) => {
      const shares = others.get(id) ?? [];
      const dollars = CEILING_DOLLARS + CEILING_DOLLARS_EACH * countCameIn([id, ...shares]);
      const usedByOthers = sumUsed(shares.flatMap((other) => monthsOf.get(other) ?? []));

      const ceiling: AiCeiling = {
        micros: BigInt(dollars * MICROS_PER_DOLLAR) - usedByOthers,
        openedById: openers.get(id) ?? null,
        // The last one is what whoever asks adds.
        usedBefore: sumUsed((monthsOf.get(id) ?? []).slice(1)),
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
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}::int, hashtext(${openedById}))::text`;
}

/** Its first bill was paid, it signed a contract, or our team said so. It never comes back. */
export async function endAiCeiling(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<boolean> {
  const { count } = await systemDb(tx, organizationId).teamsCompany.updateMany({
    data: { aiCeilingEndedAt: now },
    where: { aiCeilingEndedAt: null },
  });

  return count > 0;
}
