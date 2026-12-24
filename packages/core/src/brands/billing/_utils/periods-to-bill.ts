import "server-only";
import { type BrandPeriod, prisma } from "@zoonk/db";
import { findLivePlan } from "../../../companies/money/find-live-plan";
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
  const { planName } = await readBillTerms(prisma, organizationId);
  const live = await findLivePlan(prisma, { now: new Date(), organizationId, planName });

  return prisma.brandPeriod.findMany({
    orderBy: { startsAt: "asc" },
    where: {
      NOT: live ? { startsAt: live.startsAt, subscriptionId: live.id } : undefined,
      billedAt: null,
      organizationId,
      subscription: { provider: "zoonk" },
    },
  });
}
