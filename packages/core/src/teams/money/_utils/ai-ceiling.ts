import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MICROS_PER_DOLLAR } from "../../../brands/billing/_utils/bill-amounts";
import { everyCompanyDb, systemDb } from "../../access/system-db";
import { findOpener, listUnpaidOpenedBy } from "./opened-by";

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
  /** In dollars, as AI is counted. */
  micros: bigint;
  /** Who shares it: whoever opened several companies has one for all that never paid. Null when our team opened it. */
  openedById: string | null;
  /** What every other month used that nobody paid for: its own earlier ones, and those of the companies it shares with. */
  usedElsewhere: bigint;
};

type Company = { aiCeilingEndedAt: Date | null; organizationId: string };

/** Each account once, since whoever opened five companies is in all of them. */
async function countCameIn(
  db: TransactionClient,
  organizationIds: readonly string[],
): Promise<number> {
  const where = {
    approvedAt: { not: null },
    leftOn: null,
    organizationId: { in: [...organizationIds] },
    userId: { not: null },
  };

  if (organizationIds.length === 1) {
    return everyCompanyDb(db).teamsPerson.count({ where });
  }

  const people = await everyCompanyDb(db).teamsPerson.findMany({
    distinct: ["userId"],
    select: { userId: true },
    where,
  });

  return people.length;
}

async function readUsedElsewhere(
  db: TransactionClient,
  { organizationId, organizationIds }: { organizationId: string; organizationIds: string[] },
): Promise<bigint> {
  const months = await db.brandPeriod.findMany({
    orderBy: { startsAt: "desc" },
    select: { id: true, organizationId: true, reservedMicros: true, settledMicros: true },
    where: { organizationId: { in: organizationIds } },
  });

  // Its last month is the one whoever asks adds.
  const last = months.find((month) => month.organizationId === organizationId);

  return months
    .filter(({ id }) => id !== last?.id)
    .reduce((sum, { reservedMicros, settledMicros }) => sum + reservedMicros + settledMicros, 0n);
}

/** Null once it ended, which is how nearly every company is. */
export async function readAiCeiling(
  db: TransactionClient,
  { aiCeilingEndedAt, organizationId }: Company,
): Promise<AiCeiling | null> {
  if (aiCeilingEndedAt) {
    return null;
  }

  const openedById = await findOpener(db, organizationId);
  const shared = openedById ? await listUnpaidOpenedBy(db, openedById) : [];
  const organizationIds = [...new Set([organizationId, ...shared])];

  const [people, usedElsewhere] = await Promise.all([
    countCameIn(db, organizationIds),
    readUsedElsewhere(db, { organizationId, organizationIds }),
  ]);

  const dollars = CEILING_DOLLARS + CEILING_DOLLARS_EACH * people;
  return { micros: BigInt(dollars * MICROS_PER_DOLLAR), openedById, usedElsewhere };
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
