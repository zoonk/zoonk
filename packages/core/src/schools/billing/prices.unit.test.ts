import { BILLING_CURRENCIES } from "@zoonk/utils/currency";
import { describe, expect, it } from "vitest";
import { PRICES, getMonthPrice, getPriceCurrency } from "./prices";

describe(getMonthPrice, () => {
  it.each([
    { bill: 6, currency: "usd", plan: "school", students: 3 },
    { bill: 1800, currency: "usd", plan: "schoolAndLessons", students: 300 },
    { bill: 125_000, currency: "brl", plan: "schoolAndLessons", students: 5000 },
  ] as const)(
    "bills $students students in $currency $bill a month for $plan, whatever the size",
    ({ bill, currency, plan, students }) => {
      expect(getMonthPrice({ currency, plan, students }).bill).toBe(bill);
    },
  );

  // Without one, a school there would pay in dollars what a learner pays in their own money.
  it("has a price in every currency a learner pays in", () => {
    expect(BILLING_CURRENCIES.filter((currency) => !Object.hasOwn(PRICES, currency))).toStrictEqual(
      [],
    );
  });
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
