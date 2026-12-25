import "server-only";
import { type BrandPeriod, prisma } from "@zoonk/db";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { readBillTerms } from "./bill-terms";

/** The months of plans paid by card that ended and aren't billed yet: all but the one each live plan is in. */
export async function listPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const { planName } = await readBillTerms(prisma, organizationId);

  const live = await prisma.subscription.findMany({
    select: { id: true, periodStart: true },
    where: { endedAt: null, plan: planName, provider: "stripe", referenceId: organizationId },
  });

  return prisma.brandPeriod.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      NOT: live.map(({ id, periodStart }) => ({
        startsAt: periodStart ?? undefined,
        subscriptionId: id,
      })),
      billedAt: null,
      organizationId,
      subscription: { provider: "stripe" },
    },
  });
}

/** The same for contracts. A month is over when the contract is in another one, or ended. */
export async function listContractPeriodsToBill(organizationId: string): Promise<BrandPeriod[]> {
  const { planName, timeZone } = await readBillTerms(prisma, organizationId);
  const now = new Date();
  const live = await findLivePlan(prisma, { now, organizationId, planName });

  return prisma.brandPeriod.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      NOT: live
        ? { startsAt: getPlanMonth(live, { now, timeZone }).startsAt, subscriptionId: live.id }
        : undefined,
      billedAt: null,
      organizationId,
      subscription: { provider: "zoonk" },
    },
  });
}
