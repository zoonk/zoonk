import "server-only";
import { type BrandPeriod, db } from "@zoonk/db";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { type Card } from "../../../contracts/card";
import { readPlans } from "../../../contracts/read-plans";
import { listTeamsBillSettings } from "../../../teams/money/_utils/teams-bill-settings";
import { readBillTerms } from "./bill-terms";

/**
 * The plans by card that go on. A company of Teams has the day its plan ends on until midnight, so its last bill waits
 * for that, unless the company closed. A page of Brands ends with its plan.
 */
async function listLiveCards(organizationId: string): Promise<Card[]> {
  const { product } = await readBillTerms(db, organizationId);

  const [{ cards }, [company]] = await Promise.all([
    readPlans({ now: new Date(), organizationIds: [organizationId], product }),
    listTeamsBillSettings(db, [organizationId]),
  ]);

  const hasLastDay = company !== undefined && company.closedAt === null;
  return cards.filter(({ endedAt, isOver }) => !isOver && (hasLastDay || !endedAt));
}

/** The months of plans paid by card that ended and aren't billed yet: all but the one each live plan is in. */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const live = await listLiveCards(organizationId);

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
  const { product } = await readBillTerms(db, organizationId);
  const now = new Date();
  const live = await findLivePlan(db, { now, organizationId, product });

  return db.query.brandPeriods.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      billedAt: { isNull: true },
      organizationId,
      subscription: { provider: "zoonk" },
      ...(live && {
        NOT: { startsAt: { eq: getPlanMonth(live, now).startsAt }, subscriptionId: live.id },
      }),
    },
  });
}
