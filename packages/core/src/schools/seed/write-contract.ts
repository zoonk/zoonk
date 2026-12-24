import "server-only";
import { prisma } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { type ContractFacts, type ContractPrice } from "../../contracts/contract-terms";
import { listPayments } from "../../contracts/payment-days";
import { toMoments } from "../../contracts/shorten-contract";
import { type SchoolPlanName } from "../plans/school-plan";

export type SeededContract = Partial<ContractFacts> & {
  endsOn: string;
  /** Payments due before this day were made. */
  paidUntil?: string;
  people?: number;
  plan: SchoolPlanName;
  price?: ContractPrice;
  startsOn: string;
};

/** What our team would have given in Admin. Seeds and tests only. */
export async function writeContract({
  contract: { endsOn, paidUntil = "", people = 500, plan, price, startsOn, ...facts },
  ids: { contractId, organizationId, subscriptionId },
  timeZone,
}: {
  contract: SeededContract;
  ids: { contractId: string; organizationId: string; subscriptionId: string };
  timeZone: string;
}): Promise<void> {
  const { endsAt, startsAt } = toMoments({ endsOn, startsOn, timeZone });

  await prisma.subscription.createMany({
    data: {
      id: subscriptionId,
      periodEnd: endsAt,
      periodStart: startsAt,
      plan,
      provider: "zoonk",
      referenceId: organizationId,
      status: price ? "active" : "trialing",
    },
    skipDuplicates: true,
  });

  const { count } = await prisma.organizationContract.createMany({
    data: {
      ...facts,
      currency: price?.currency,
      endsOn: parseIsoDay(endsOn),
      givenAt: startsAt,
      id: contractId,
      organizationId,
      payEveryMonths: price?.payEveryMonths,
      payHow: price?.payHow,
      people,
      price: price && BigInt(price.amount),
      product: "schools",
      startsOn: parseIsoDay(startsOn),
      state: "agreed",
      subscriptionId,
    },
    skipDuplicates: true,
  });

  // Its days count from today, so the same seed on another day would add every payment again.
  if (count === 0) {
    return;
  }

  await prisma.contractPayment.createMany({
    data: listPayments({ endsOn, people, plan, price: price ?? null, startsOn }).map(
      ({ amount, dueOn }) => ({
        amount,
        contractId,
        dueOn: parseIsoDay(dueOn),
        paidOn: dueOn < paidUntil ? parseIsoDay(dueOn) : null,
      }),
    ),
    skipDuplicates: true,
  });
}
