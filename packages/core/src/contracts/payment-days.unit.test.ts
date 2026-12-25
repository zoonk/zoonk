import { describe, expect, it } from "vitest";
import { type ContractTerms } from "./contract-terms";
import { listPayments } from "./payment-days";

const PRICE: ContractTerms["price"] = {
  amount: 10_000_000,
  currency: "BRL",
  payEveryMonths: 1,
  payHow: "bankTransfer",
  unit: "everyone",
};

function agreed(terms: Partial<ContractTerms>): ContractTerms {
  return {
    ai: null,
    endsOn: "2028-01-31",
    people: 1200,
    plan: "schoolAndLessons",
    price: PRICE,
    startsOn: "2027-02-01",
    ...terms,
  };
}

describe(listPayments, () => {
  it("asks for the whole price and not a cent more or less", () => {
    const payments = listPayments(agreed({}));

    expect(payments).toHaveLength(12);
    expect(payments.reduce((sum, { amount }) => sum + (amount ?? 0), 0)).toBe(PRICE.amount);

    expect(payments.map(({ dueOn }) => dueOn).slice(0, 3)).toStrictEqual([
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it.each([
    { days: ["2027-02-28", "2027-05-31", "2027-08-31", "2027-11-30"], every: 3 as const },
    { days: ["2027-02-28", "2027-08-31"], every: 6 as const },
    { days: ["2027-02-28"], every: null },
  ])("spreads it every $every months", ({ days, every }) => {
    const price = { ...PRICE, payEveryMonths: every };

    expect(listPayments(agreed({ price })).map(({ dueOn }) => dueOn)).toStrictEqual(days);
  });

  it("never asks twice on one day, whatever day it starts, or after its last day", () => {
    const days = listPayments(agreed({ endsOn: "2028-02-10", startsOn: "2027-01-31" })).map(
      ({ dueOn }) => dueOn,
    );

    expect(new Set(days).size).toBe(days.length);
    expect(days.toSorted()).toStrictEqual(days);
    expect(days.at(-1)).toBe("2028-02-10");
  });

  it("leaves an amount open when it depends on how many used it", () => {
    const price: ContractTerms["price"] = { ...PRICE, unit: "personMonth" };

    expect(new Set(listPayments(agreed({ price })).map(({ amount }) => amount))).toStrictEqual(
      new Set([null]),
    );
  });

  it.each([
    { days: ["2027-04-30", "2027-07-31", "2027-10-31", "2028-01-31"], every: 3 as const },
    { days: ["2027-07-31", "2028-01-31"], every: 6 as const },
    { days: ["2028-01-31"], every: null },
  ])(
    "asks for each person at the end of the months it's for, every $every months",
    ({ days, every }) => {
      const price: ContractTerms["price"] = {
        ...PRICE,
        payEveryMonths: every,
        unit: "personMonth",
      };

      expect(listPayments(agreed({ price })).map(({ dueOn }) => dueOn)).toStrictEqual(days);
    },
  );

  it("asks nothing for a trial", () => {
    expect(listPayments(agreed({ price: null }))).toStrictEqual([]);
  });
});
