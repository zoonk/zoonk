import { type TransactionClient, prisma, sql } from "@zoonk/db";
import { getUsagePeriodStarts } from "./usage-periods";

const CLAIMED_DAY_MICROS = 25_000_000;

/** A page nobody claimed gives whoever tries it a real lesson, and little more. */
const UNCLAIMED_DAY_MICROS = 5_000_000;

async function getDayBudget(db: TransactionClient, organizationId: string): Promise<number> {
  const site = await db.brandSite.findUnique({
    select: { claimedAt: true },
    where: { organizationId },
  });

  return site?.claimedAt ? CLAIMED_DAY_MICROS : UNCLAIMED_DAY_MICROS;
}

type SiteSpend = {
  costMicros: number;
  now: Date;
  organizationId: string;
  transaction: TransactionClient;
};

export async function readSiteGuestLeft({
  now,
  organizationId,
}: Pick<SiteSpend, "now" | "organizationId">): Promise<number> {
  const [budget, today] = await Promise.all([
    getDayBudget(prisma, organizationId),
    prisma.brandGuestSpendDay.findUnique({
      where: { organizationDay: { day: getUsagePeriodStarts(now).day, organizationId } },
    }),
  ]);

  return Math.max(0, budget - (today?.spentMicros ?? 0));
}

export async function claimSiteGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: SiteSpend): Promise<boolean> {
  const budget = await getDayBudget(transaction, organizationId);

  if (costMicros > budget) {
    return false;
  }

  // One statement, so two guests can't both take the last of the day.
  const spent = await transaction.$queryRaw<unknown[]>(sql`
    INSERT INTO brand_guest_spend_days (organization_id, day, spent_micros)
    VALUES (${organizationId}::uuid, ${getUsagePeriodStarts(now).day}::date, ${costMicros})
    ON CONFLICT (organization_id, day) DO UPDATE
      SET spent_micros = brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros
      WHERE brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros <= ${budget}
    RETURNING spent_micros
  `);

  return spent.length > 0;
}

export async function refundSiteGuestSpend({
  costMicros,
  now,
  organizationId,
  transaction,
}: SiteSpend): Promise<void> {
  await transaction.$executeRaw(sql`
    UPDATE brand_guest_spend_days
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE organization_id = ${organizationId}::uuid AND day = ${getUsagePeriodStarts(now).day}::date
  `);
}
