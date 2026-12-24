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

async function sumUsed(
  db: TransactionClient,
  { isBefore = false, organizationIds }: { isBefore?: boolean; organizationIds: string[] },
): Promise<bigint> {
  const months = await db.brandPeriod.findMany({
    orderBy: { startsAt: "desc" },
    select: { reservedMicros: true, settledMicros: true },
    // The last one is what whoever asks adds.
    skip: isBefore ? 1 : 0,
    where: { organizationId: { in: organizationIds } },
  });

  return months.reduce(
    (sum, { reservedMicros, settledMicros }) => sum + reservedMicros + settledMicros,
    0n,
  );
}

/** Null once it ended, which is how nearly every company is. */
export async function readAiCeiling(
  db: TransactionClient,
  { aiCeilingEndedAt, organizationId }: Company,
): Promise<AiCeiling | null> {
  if (aiCeilingEndedAt) {
    return null;
  }

  const opener = await findOpener(db, organizationId);
  // Whoever handed it over can't pause it by what they do elsewhere. What it used still counts for them.
  const opened = opener?.isStillOwner ? await listUnpaidOpenedBy(db, opener.userId) : [];
  const others = opened.filter((id) => id !== organizationId);

  const [people, usedBefore, usedByOthers] = await Promise.all([
    countCameIn(db, [organizationId, ...others]),
    sumUsed(db, { isBefore: true, organizationIds: [organizationId] }),
    others.length > 0 ? sumUsed(db, { organizationIds: others }) : 0n,
  ]);

  const dollars = CEILING_DOLLARS + CEILING_DOLLARS_EACH * people;

  return {
    micros: BigInt(dollars * MICROS_PER_DOLLAR) - usedByOthers,
    openedById: opener?.userId ?? null,
    usedBefore,
  };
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
