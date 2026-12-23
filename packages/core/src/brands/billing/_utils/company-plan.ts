import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";

/** The plan's name in our subscription rows and its price's lookup key in Stripe. */
export const COMPANY_PLAN = { lookupKey: "company_monthly", name: "company" } as const;

/** How long Stripe gets to be asked again after a failed renewal before learners pay their own way. */
export const PAYMENT_GRACE_DAYS = 7;

export const SUBSCRIPTION_CENTS = BRAND_PRICES.month;
