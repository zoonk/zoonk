import { describe, expect, it } from "vitest";
import { estimateTeamMonth } from "./team-amounts";

describe(estimateTeamMonth, () => {
  it.each([
    { currency: "usd", people: 10, total: 5700 },
    { currency: "usd", people: 50, total: 28_600 },
    { currency: "usd", people: 150, total: 85_900 },
    { currency: "usd", people: 200, total: 114_600 },
    { currency: "brl", people: 50, total: 115_700 },
  ] as const)(
    "quotes $people people $total cents a month in $currency",
    ({ currency, people, total }) => {
      expect(estimateTeamMonth({ currency, people, withCalls: true }).total).toBe(total);
    },
  );

  it("takes the calls off the month of a team that turns them off", () => {
    expect(estimateTeamMonth({ currency: "usd", people: 50, withCalls: false })).toMatchObject({
      calls: { amount: 0 },
      total: 28_000,
    });
  });

  it("costs one person alone nothing", () => {
    expect(estimateTeamMonth({ currency: "usd", people: 1, withCalls: true })).toMatchObject({
      team: 0,
      total: 0,
    });
  });
});
