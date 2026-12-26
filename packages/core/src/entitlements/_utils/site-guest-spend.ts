import { type TransactionClient, db } from "@zoonk/db";
import { findBrandSubscription } from "../../brands/sites/subscription";
import { claimCompanyDay, refundCompanyDay } from "./company-day";
import { claimSharedDay, readSharedDayLeft, refundSharedDay } from "./shared-guest-day";
import { getUsagePeriodStarts } from "./usage-periods";

const CLAIMED_DAY_MICROS = 25_000_000;

/** A page nobody claimed gives whoever tries it a real lesson, and little more. */
const UNCLAIMED_DAY_MICROS = 5_000_000;

async function getDayBudget(client: TransactionClient, organizationId: string): Promise<number> {
  const site = await client.query.brandSites.findFirst({
    columns: { claimedAt: true },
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
  client: TransactionClient,
  { now, organizationId }: Pick<SiteSpend, "now" | "organizationId">,
): Promise<boolean> {
  return !(await findBrandSubscription({ db: client, now, organizationId }));
}

export async function readSiteGuestLeft({
  now,
  organizationId,
}: Pick<SiteSpend, "now" | "organizationId">): Promise<number> {
  const [budget, isShared, today] = await Promise.all([
    getDayBudget(db, organizationId),
    sharesUnpaidDay(db, { now, organizationId }),
    db.query.brandGuestSpendDays.findFirst({
      where: { day: { eq: getUsagePeriodStarts(now).day }, organizationId },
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
