import "server-only";
import { type ExchangeRates, parseExchangeRates } from "./parse-exchange-rates";

/** The European Central Bank's reference rates: public, with no key, and new each working day. */
const RATES_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const TIMEOUT_MS = 10_000;

/** Throws when the bank doesn't answer, or its file lacks a currency we bill in. */
export async function readExchangeRates(): Promise<ExchangeRates> {
  const response = await fetch(RATES_URL, {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`The central bank's rates answered ${response.status}`);
  }

  return parseExchangeRates(await response.text());
}
