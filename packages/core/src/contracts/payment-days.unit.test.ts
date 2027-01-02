import { toIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { type ContractTerms } from "./contract-terms";
import { getCountedDays, listInstallments } from "./payment-days";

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

describe(listInstallments, () => {
  it("asks for the whole price and not a cent more or less", () => {
    const payments = listInstallments(agreed({}));

    expect(payments).toHaveLength(12);
    expect(payments.reduce((sum, { amount }) => sum + amount, 0)).toBe(PRICE.amount);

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

    expect(listInstallments(agreed({ price })).map(({ dueOn }) => dueOn)).toStrictEqual(days);
  });

  it("never asks twice on one day, whatever day it starts, or after its last day", () => {
    const days = listInstallments(agreed({ endsOn: "2028-02-10", startsOn: "2027-01-31" })).map(
      ({ dueOn }) => dueOn,
    );

    expect(new Set(days).size).toBe(days.length);
    expect(days.toSorted()).toStrictEqual(days);
    expect(days.at(-1)).toBe("2028-02-10");
  });

  it("has none for each person, whose amount nobody knows yet, or for a trial", () => {
    expect(listInstallments(agreed({ price: { ...PRICE, unit: "personMonth" } }))).toStrictEqual(
      [],
    );

    expect(listInstallments(agreed({ price: null }))).toStrictEqual([]);
  });
});

describe(getCountedDays, () => {
  const contract = {
    endsOn: new Date("2027-08-31"),
    payEveryMonths: 3,
    price: 400,
    priceUnit: "personMonth" as const,
    startsOn: new Date("2027-01-01"),
    stopsOn: null,
  };

  const listAt = (changed: Partial<Parameters<typeof getCountedDays>[0]>, days: string[]) =>
    days.map((day) => {
      const counted = getCountedDays({ ...contract, ...changed }, new Date(day));
      return counted && [counted.from, counted.to].map((edge) => toIsoDay(edge));
    });

  it("asks for each person at the end of the months it's for, and with the last day that was agreed", () => {
    expect(listAt({}, ["2027-01-01", "2027-03-31", "2027-04-01", "2027-07-15"])).toStrictEqual([
      ["2027-01-01", "2027-03-31"],
      ["2027-01-01", "2027-03-31"],
      ["2027-04-01", "2027-06-30"],
      ["2027-07-01", "2027-08-31"],
    ]);
  });

  it("goes on at the same pace after it, and by the month when it was paid at once", () => {
    expect(listAt({}, ["2027-09-01"])).toStrictEqual([["2027-09-01", "2027-11-30"]]);

    expect(listAt({ payEveryMonths: null }, ["2027-02-10", "2027-09-10"])).toStrictEqual([
      ["2027-01-01", "2027-08-31"],
      ["2027-09-01", "2027-09-30"],
    ]);
  });

  it("stops where the contract does", () => {
    expect(listAt({ stopsOn: new Date("2027-05-10") }, ["2027-04-20"])).toStrictEqual([
      ["2027-04-01", "2027-05-10"],
    ]);
  });
});
