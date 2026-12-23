import { BILL_CURRENCIES, type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { z } from "zod";

export type ExchangeRates = {
  /** The bank's own day, such as 2026-12-23. On a weekend it's the last working day. */
  day: string;
  rates: { currency: BillCurrency; perDollar: number }[];
};

const rateSchema = z.coerce.number().positive();

function readPerEuro(xml: string, currency: BillCurrency): number {
  if (currency === "eur") {
    return 1;
  }

  const code = currency.toUpperCase();
  const pattern = new RegExp(`currency=['"]${code}['"]\\s+rate=['"](?<rate>[\\d.]+)['"]`, "u");
  const { data } = rateSchema.safeParse(pattern.exec(xml)?.groups?.rate);

  if (data === undefined) {
    throw new Error(`The central bank's file has no rate for ${code}`);
  }

  return data;
}

/** The file says how much of each currency one euro buys. AI costs are in dollars, so ours start there. */
export function parseExchangeRates(xml: string): ExchangeRates {
  const time = /<Cube\s+time=['"](?<time>[\d-]+)['"]/u.exec(xml)?.groups?.time;
  const day = z.iso.date().safeParse(time);

  if (!day.success) {
    throw new Error("The central bank's file has no day");
  }

  const dollar = readPerEuro(xml, "usd");

  return {
    day: day.data,
    rates: BILL_CURRENCIES.map((currency) => ({
      currency,
      perDollar: readPerEuro(xml, currency) / dollar,
    })),
  };
}
