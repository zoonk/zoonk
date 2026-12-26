import "server-only";
import { db, tables } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { readExchangeRates } from "./read-exchange-rates";

export async function saveExchangeRates(): Promise<void> {
  const { day, rates } = await readExchangeRates();

  const rows = rates
    .filter(({ currency }) => currency !== DEFAULT_CURRENCY)
    .map(({ currency, perDollar }) => ({
      currency,
      day: new Date(`${day}T00:00:00Z`),
      rate: String(perDollar),
    }));

  if (rows.length > 0) {
    await db.insert(tables.exchangeRates).values(rows).onConflictDoNothing();
  }
}
