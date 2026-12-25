import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type LivePlan } from "./find-live-plan";

/** Null for dollars. Throws while we have no rate, since a month can't open without one. */
export async function readNewestRate(tx: TransactionClient, currency: string) {
  if (currency === DEFAULT_CURRENCY) {
    return null;
  }

  const newest = await tx.query.exchangeRates.findFirst({
    columns: { rate: true },
    orderBy: { day: "desc" },
    where: { currency },
  });

  if (!newest) {
    throw new Error(`No exchange rate for ${currency} yet, so no month can open in it`);
  }

  return newest.rate;
}

async function readContractPrice(tx: TransactionClient, plan: LivePlan): Promise<number | null> {
  const contract = await tx.query.organizationContracts.findFirst({
    columns: { price: true, priceUnit: true },
    where: { subscriptionId: plan.id },
  });

  return contract?.priceUnit === "personMonth" && contract.price !== null
    ? Number(contract.price)
    : null;
}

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

  const last = await tx.query.brandPeriods.findFirst({
    columns: { personCents: true },
    orderBy: { startsAt: "desc" },
    where: { subscriptionId: plan.id },
  });

  if (!last) {
    throw new Error(`Plan ${plan.id} never said what a person costs`);
  }

  return last.personCents;
}
