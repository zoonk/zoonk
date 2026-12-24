import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MICROS_PER_DOLLAR } from "../../../brands/billing/_utils/bill-amounts";
import { everyCompanyDb, systemDb } from "../../access/system-db";

/**
 * The most a company's AI may cost, in dollars, until its first bill is paid. A card is saved with nothing charged,
 * so until then it proves only that it exists: an empty one could have courses written for a month, and a week
 * more while it fails, and we'd pay for them. It grows with the people who came in, who are harder to make up than
 * names on a list. Whoever needs more before that talks to us, and our team lifts it.
 */
const CEILING_DOLLARS = 50;
const CEILING_DOLLARS_EACH = 2;

export type AiCeiling = {
  /** In dollars, as AI is counted. */
  micros: bigint;
  /** What the months before the last one used. None of them was paid either. */
  usedBefore: bigint;
};

type Company = { aiCeilingEndedAt: Date | null; organizationId: string };

function countCameIn(db: TransactionClient, organizationId: string): Promise<number> {
  return everyCompanyDb(db).teamsPerson.count({
    where: { approvedAt: { not: null }, leftOn: null, organizationId, userId: { not: null } },
  });
}

async function readUsedBefore(db: TransactionClient, organizationId: string): Promise<bigint> {
  const earlier = await db.brandPeriod.findMany({
    orderBy: { startsAt: "desc" },
    select: { settledMicros: true },
    skip: 1,
    where: { organizationId },
  });

  return earlier.reduce((sum, { settledMicros }) => sum + settledMicros, 0n);
}

/** Null once it ended, which is how nearly every company is. */
export async function readAiCeiling(
  db: TransactionClient,
  { aiCeilingEndedAt, organizationId }: Company,
): Promise<AiCeiling | null> {
  if (aiCeilingEndedAt) {
    return null;
  }

  const [people, usedBefore] = await Promise.all([
    countCameIn(db, organizationId),
    readUsedBefore(db, organizationId),
  ]);

  const dollars = CEILING_DOLLARS + CEILING_DOLLARS_EACH * people;
  return { micros: BigInt(dollars * MICROS_PER_DOLLAR), usedBefore };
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
