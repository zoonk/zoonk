import "server-only";
import { type BrandPeriod, db } from "@zoonk/db";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { readBillTerms } from "./bill-terms";

/** The months of plans paid by card that ended and aren't billed yet: all but the one each live plan is in. */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const { planName } = await readBillTerms(db, organizationId);

  const live = await db.query.subscriptions.findMany({
    columns: { id: true, periodStart: true },
    where: {
      endedAt: { isNull: true },
      plan: planName,
      provider: "stripe",
      referenceId: organizationId,
    },
  });

  return db.query.brandPeriods.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      billedAt: { isNull: true },
      organizationId,
      subscription: { provider: "stripe" },
      ...(live.length > 0 && {
        NOT: {
          OR: live.map(({ id, periodStart }) => ({
            ...(periodStart && { startsAt: { eq: periodStart } }),
            subscriptionId: id,
          })),
        },
      }),
    },
  });
}

/** The same for contracts. A month is over when the contract is in another one, or ended. */
export async function listContractPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const { planName, timeZone } = await readBillTerms(db, organizationId);
  const now = new Date();
  const live = await findLivePlan(db, { now, organizationId, planName });

  return db.query.brandPeriods.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      billedAt: { isNull: true },
      organizationId,
      subscription: { provider: "zoonk" },
      ...(live && {
        NOT: {
          startsAt: { eq: getPlanMonth(live, { now, timeZone }).startsAt },
          subscriptionId: live.id,
        },
      }),
    },
  });
}
