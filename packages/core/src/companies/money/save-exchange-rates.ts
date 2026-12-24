import "server-only";
import { prisma } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { readExchangeRates } from "./read-exchange-rates";

/** The day's rates, once: a day that's saved never changes. */
export async function saveExchangeRates(): Promise<void> {
  const { day, rates } = await readExchangeRates();

  await prisma.exchangeRate.createMany({
    data: rates
      .filter(({ currency }) => currency !== DEFAULT_CURRENCY)
      .map(({ currency, perDollar }) => ({
        currency,
        day: new Date(`${day}T00:00:00Z`),
        rate: perDollar,
      })),
    skipDuplicates: true,
  });
}
