import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type PriceTable } from "./prices";
import { readPrices } from "./read-prices";

/**
 * The prices for a page, read from Stripe again every fifteen minutes. A page that's kept stays as it was while
 * Stripe doesn't answer, since this throws instead of leaving one with no price.
 */
export async function getPrices(): Promise<PriceTable> {
  "use cache";

  return readPrices();
}

/** For a page with more than prices on it. Null while Stripe doesn't answer. */
export async function findPriceTable(): Promise<PriceTable | null> {
  const { data, error } = await safeAsync(() => getPrices());

  if (error) {
    reportFailure("Couldn't read the schools' prices from Stripe", { error });
  }

  return data;
}
