import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { MICROS_PER_CENT } from "./_utils/bill-amounts";

const LARGEST_BIGINT = 2n ** 63n - 1n;

/**
 * What a company can set as its monthly limit, in US cents. The whole bill counts toward it, so the
 * lowest is the subscription alone, which leaves nothing for lessons. The highest is what the
 * column's 64-bit count of micros can hold.
 */
export const MONTHLY_LIMIT_CENTS = {
  max: Number(LARGEST_BIGINT / BigInt(MICROS_PER_CENT)),
  min: BRAND_PRICES.month,
} as const;
