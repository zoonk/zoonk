import "server-only";
import { DEFAULT_CURRENCY, countryToCurrency } from "@zoonk/utils/currency";
import { getIpCountry } from "@zoonk/utils/locale-request";
import { headers } from "next/headers";

/** By the same country as `/pricing`'s page (`page-routes.ts`), so both show the same price. */
export async function getRequestBillingCurrency(): Promise<string> {
  "use cache: private";
  const country = getIpCountry(await headers());
  return country ? countryToCurrency(country) : DEFAULT_CURRENCY;
}
