import { describe, expect, it } from "vitest";
import { findPrices, getPriceCurrency, quoteMonth } from "./prices";

const TABLE = {
  brl: { currency: "brl", school: 400, schoolAndLessons: 1100 },
  usd: { currency: "usd", school: 100, schoolAndLessons: 300 },
};

describe(quoteMonth, () => {
  it.each([
    { amount: 300, currency: "usd", plan: "school", students: 3 },
    { amount: 5_500_000, currency: "brl", plan: "schoolAndLessons", students: 5000 },
    // A country Stripe has no price in.
    { amount: 90_000, currency: "clp", plan: "schoolAndLessons", students: 300 },
    { amount: 100, currency: "usd", plan: "school", students: 0 },
  ] as const)(
    "bills $students students in $currency $amount a month for $plan",
    ({ amount, currency, plan, students }) => {
      expect(quoteMonth({ plan, prices: findPrices(TABLE, currency), students }).amount).toBe(
        amount,
      );
    },
  );
});

describe(getPriceCurrency, () => {
  it.each([
    { currency: "usd", place: "US-OR" },
    { currency: "brl", place: "BR-SC" },
    { currency: "eur", place: "PT" },
    { currency: "cop", place: "CO" },
    { currency: "usd", place: "ZZ" },
  ])("prices a school in $place in $currency", ({ currency, place }) => {
    expect(getPriceCurrency(place)).toBe(currency);
  });
});
