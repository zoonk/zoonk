import { describe, expect, it } from "vitest";
import { getMonthlyEquivalent, getYearlySavings } from "./billing-prices";

describe(getMonthlyEquivalent, () => {
  it("returns the yearly price divided across twelve months", () => {
    const monthlyEquivalent = getMonthlyEquivalent({
      yearlyPrice: { amount: 18_000, currency: "usd" },
    });

    expect(monthlyEquivalent).toStrictEqual({ amount: 1500, currency: "usd" });
  });
});

describe(getYearlySavings, () => {
  it("returns what a year saves over twelve monthly payments", () => {
    const savings = getYearlySavings({
      monthlyPrice: { amount: 2000, currency: "usd" },
      yearlyPrice: { amount: 18_000, currency: "usd" },
    });

    expect(savings).toStrictEqual({ amount: 6000, currency: "usd" });
  });

  it("does not claim savings when yearly billing is not cheaper", () => {
    const savings = getYearlySavings({
      monthlyPrice: { amount: 1000, currency: "usd" },
      yearlyPrice: { amount: 12_000, currency: "usd" },
    });

    expect(savings).toBeNull();
  });
});
