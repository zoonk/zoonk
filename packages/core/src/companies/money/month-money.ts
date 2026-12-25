import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { saveExchangeRates } from "./save-exchange-rates";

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

/**
 * Before a plan starts, since its first month can't open without a rate. Our hourly job stores one, and until it
 * first did, whoever starts a plan has it read here. False when the bank doesn't answer either.
 */
export async function ensureRate(currency: string): Promise<boolean> {
  if (
    currency === DEFAULT_CURRENCY ||
    (await prisma.exchangeRate.count({ where: { currency } })) > 0
  ) {
    return true;
  }

  const { error } = await safeAsync(() => saveExchangeRates());

  if (error) {
    reportFailure("A company can't start paying: we have no exchange rate yet", {
      error,
      key: currency,
    });
  }

  return !error;
}

type Plan = { id: string; provider: "stripe" | "zoonk" };

async function readContractPrice(tx: TransactionClient, plan: Plan): Promise<number | null> {
  const contract = await tx.organizationContract.findUnique({
    select: { price: true, priceUnit: true },
    where: { subscriptionId: plan.id },
  });

  return contract?.priceUnit === "personMonth" && contract.price !== null
    ? Number(contract.price)
    : null;
}

export async function readPersonCents(
  tx: TransactionClient,
  { agreed, plan }: { agreed?: number; plan: Plan },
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
