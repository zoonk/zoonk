import "server-only";
import { type BrandPeriod, type Filter, asc, db } from "@zoonk/db";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { type Card } from "../../../contracts/card";
import { readPlans } from "../../../contracts/read-plans";
import { readBillTerms } from "./bill-terms";

/**
 * The plans by card that go on. A company of Teams has the day its plan ends on until midnight, so its last bill waits
 * for that, and closing ends it at once. A page of Brands ends with its plan.
 */
async function listLiveCards(organizationId: string): Promise<Card[]> {
  const { product } = await readBillTerms(db, organizationId);

  const { cards } = await readPlans({
    now: new Date(),
    organizationIds: [organizationId],
    product,
  });

  return cards.filter(({ endedAt, isOver }) => !isOver && (product === "teams" || !endedAt));
}

/** The oldest first, so they're billed in the order they were used. */
function listUnbilled(where: Filter<"brandPeriods">): Promise<BrandPeriod[]> {
  return db.query.brandPeriods.findMany({
    orderBy: (row) => [asc(row.startsAt), asc(row.id)],
    where: { ...where, billedAt: { isNull: true } },
  });
}

/** The months of plans paid by card that ended and aren't billed yet: all but the one each live plan is in. */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const live = await listLiveCards(organizationId);

  return listUnbilled({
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
  });
}

/** The same for contracts. A month is over when the contract is in another one, or ended. */
export async function listContractPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const { product } = await readBillTerms(db, organizationId);
  const now = new Date();
  const live = await findLivePlan(db, { now, organizationId, product });

  return listUnbilled({
    organizationId,
    subscription: { provider: "zoonk" },
    ...(live && {
      NOT: { startsAt: { eq: getPlanMonth(live, now).startsAt }, subscriptionId: live.id },
    }),
  });
}
