import { type TransactionClient, executeSql, prisma, queryRows, sql } from "@zoonk/db";
import { findBrandSubscription } from "../../brands/sites/subscription";
import { claimSharedDay, readSharedDayLeft, refundSharedDay } from "./shared-guest-day";
import { getUsagePeriodStarts } from "./usage-periods";

const CLAIMED_DAY_MICROS = 25_000_000;

/** A page nobody claimed gives whoever tries it a real lesson, and little more. */
const UNCLAIMED_DAY_MICROS = 5_000_000;

async function getDayBudget(db: TransactionClient, organizationId: string): Promise<number> {
  const site = await db.orm.public.BrandSite.where({ organizationId }).select("claimedAt").first();

  return site?.claimedAt ? CLAIMED_DAY_MICROS : UNCLAIMED_DAY_MICROS;
}

type SiteSpend = {
  costMicros: number;
  now: Date;
  organizationId: string;
  transaction: TransactionClient;
};

/** Pages nobody pays for add up, so together they have a day of their own too. */
async function sharesUnpaidDay(
  db: TransactionClient,
  { now, organizationId }: Pick<SiteSpend, "now" | "organizationId">,
): Promise<boolean> {
  return (await findBrandSubscription({ db, now, organizationId })) === null;
}

export async function readSiteGuestLeft({
  now,
  organizationId,
}: Pick<SiteSpend, "now" | "organizationId">): Promise<number> {
  const [budget, isShared, today] = await Promise.all([
    getDayBudget(prisma, organizationId),
    sharesUnpaidDay(prisma, { now, organizationId }),
    prisma.orm.public.BrandGuestSpendDay.where({
      day: getUsagePeriodStarts(now).day,
      organizationId,
    }).first(),
  ]);

  const left = Math.max(0, budget - (today?.spentMicros ?? 0));
  return isShared ? Math.min(left, await readSharedDayLeft({ now, pool: "unpaidPages" })) : left;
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
  const spent = await queryRows(
    sql`
    INSERT INTO brand_guest_spend_days (organization_id, day, spent_micros)
    VALUES (${organizationId}::uuid, ${getUsagePeriodStarts(now).day}::date, ${costMicros})
    ON CONFLICT (organization_id, day) DO UPDATE
      SET spent_micros = brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros
      WHERE brand_guest_spend_days.spent_micros + EXCLUDED.spent_micros <= ${budget}
    RETURNING spent_micros
  `,
    { spent_micros: "pg/int4@1" },
    transaction,
  );

  if (spent.length === 0) {
    return false;
  }

  if (
    !(await sharesUnpaidDay(transaction, { now, organizationId })) ||
    (await claimSharedDay({ costMicros, now, pool: "unpaidPages", transaction }))
  ) {
    return true;
  }

  await refundPageDay({ costMicros, now, organizationId, transaction });
  return false;
}

export async function refundSiteGuestSpend(spend: SiteSpend): Promise<void> {
  await refundPageDay(spend);

  if (await sharesUnpaidDay(spend.transaction, spend)) {
    await refundSharedDay({ ...spend, pool: "unpaidPages" });
  }
}

async function refundPageDay({
  costMicros,
  now,
  organizationId,
  transaction,
}: SiteSpend): Promise<void> {
  await executeSql(
    sql`
    UPDATE brand_guest_spend_days
    SET spent_micros = GREATEST(0, spent_micros - ${costMicros})
    WHERE organization_id = ${organizationId}::uuid AND day = ${getUsagePeriodStarts(now).day}::date
  `,
    transaction,
  );
}
