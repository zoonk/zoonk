import "server-only";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { AI_PRICE_LOOKUP_KEY } from "../../../brands/billing/_utils/company-plan";
import { findPrices, readAiPrice } from "../../../brands/billing/_utils/company-price";
import { TEAMS_PLAN } from "./teams-plan";

/**
 * The prices a checkout sells. The plan's own is zero in every currency, since its people and its AI are lines we add
 * when a month closes, so one that asks for money now is refused.
 */
export async function getTeamsPriceIds(
  currency: BillCurrency,
): Promise<{ ai: string; month: string }> {
  const prices = await findPrices([TEAMS_PLAN.lookupKey, AI_PRICE_LOOKUP_KEY]);
  const month = prices.get(TEAMS_PLAN.lookupKey);

  if (
    month?.currency_options?.[currency]?.unit_amount !== 0 ||
    month.recurring?.interval !== "month" ||
    month.recurring.interval_count !== 1
  ) {
    throw new Error(
      `Stripe has no free monthly price in ${currency} under ${TEAMS_PLAN.lookupKey}`,
    );
  }

  return { ai: readAiPrice(prices.get(AI_PRICE_LOOKUP_KEY)).id, month: month.id };
}
