import { type PriceTable } from "./prices";

/**
 * What a run without Stripe shows: tests, previews and a computer with no key. Invented, so nobody takes them for
 * ours. Production never reads them.
 */
export const MADE_UP_PRICES = {
  brl: { currency: "brl", school: 400, schoolAndLessons: 1100 },
  jpy: { currency: "jpy", school: 170, schoolAndLessons: 510 },
  usd: { currency: "usd", school: 100, schoolAndLessons: 300 },
} as const satisfies PriceTable;
