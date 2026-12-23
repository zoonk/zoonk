import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type LivePlan } from "./find-live-plan";

/** Null for dollars. Throws while we have no rate, since a month can't open without one. */
export async function readNewestRate(tx: TransactionClient, currency: string) {
  if (currency === DEFAULT_CURRENCY) {
    return null;
  }

  const newest = await tx.exchangeRate.findFirst({
    orderBy: { day: "desc" },
    select: { rate: true },
    where: { currency },
  });

  if (!newest) {
    throw new Error(`No exchange rate for ${currency} yet, so no month can open in it`);
  }

  return newest.rate;
}

async function readContractPrice(tx: TransactionClient, plan: LivePlan): Promise<number | null> {
  const contract = await tx.organizationContract.findUnique({
    select: { price: true, priceUnit: true },
    where: { subscriptionId: plan.id },
  });

  return contract?.priceUnit === "personMonth" && contract.price !== null
    ? Number(contract.price)
    : null;
}

/**
 * What one person costs in the month about to open: the contract's price, what the checkout just said, or the
 * same as the month before. Null when a contract has one amount for everybody.
 */
export async function readPersonCents(
  tx: TransactionClient,
  { agreed, plan }: { agreed?: number; plan: LivePlan },
): Promise<number | null> {
  if (plan.provider === "zoonk") {
    return readContractPrice(tx, plan);
  }

  if (agreed !== undefined) {
    return agreed;
  }

  const last = await tx.brandPeriod.findFirst({
    orderBy: { startsAt: "desc" },
    select: { personCents: true },
    where: { subscriptionId: plan.id },
  });

  if (!last) {
    throw new Error(`Plan ${plan.id} never said what a person costs`);
  }

  return last.personCents;
}
