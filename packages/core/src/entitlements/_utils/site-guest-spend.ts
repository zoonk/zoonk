import { type TransactionClient, prisma } from "@zoonk/db";
import { findBrandSubscription } from "../../brands/sites/subscription";
import { claimCompanyDay, refundCompanyDay } from "./company-day";
import { claimSharedDay, readSharedDayLeft, refundSharedDay } from "./shared-guest-day";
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
    prisma.brandGuestSpendDay.findUnique({
      where: { organizationDay: { day: getUsagePeriodStarts(now).day, organizationId } },
    }),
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
  const budgetMicros = await getDayBudget(transaction, organizationId);

  if (!(await claimCompanyDay({ budgetMicros, costMicros, now, organizationId, transaction }))) {
    return false;
  }

  if (
    !(await sharesUnpaidDay(transaction, { now, organizationId })) ||
    (await claimSharedDay({ costMicros, now, pool: "unpaidPages", transaction }))
  ) {
    return true;
  }

  await refundCompanyDay({ costMicros, now, organizationId, transaction });
  return false;
}

export async function refundSiteGuestSpend(spend: SiteSpend): Promise<void> {
  await refundCompanyDay(spend);

  if (await sharesUnpaidDay(spend.transaction, spend)) {
    await refundSharedDay({ ...spend, pool: "unpaidPages" });
  }
}
