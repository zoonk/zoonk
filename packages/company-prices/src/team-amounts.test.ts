import { describe, expect, it } from "vitest";
import { TEAM_PRICES, estimateTeamMonth } from "./team-amounts";

describe(estimateTeamMonth, () => {
  it.each([
    { currency: "usd", people: 10, total: 5700 },
    { currency: "usd", people: 50, total: 28_600 },
    { currency: "usd", people: 150, total: 85_700 },
    { currency: "usd", people: 200, total: 114_200 },
    { currency: "brl", people: 50, total: 116_600 },
  ] as const)(
    "quotes $people people $total cents a month in $currency",
    ({ currency, people, total }) => {
      expect(estimateTeamMonth({ currency, people, withCalls: true }).total).toBe(total);
    },
  );

  it("adds up from the prices the page says, so anybody can check it", () => {
    const { call, chat, lesson, person } = TEAM_PRICES.usd;

    const { amounts, counts, total } = estimateTeamMonth({
      currency: "usd",
      people: 10,
      withCalls: true,
    });

    expect(amounts).toStrictEqual({
      calls: counts.calls * call,
      chats: counts.chats * chat,
      lessons: counts.lessons * lesson,
      team: 10 * person,
    });

    expect(total).toBe(5700);
  });

  it("takes the calls off the month of a team that turns them off", () => {
    expect(estimateTeamMonth({ currency: "usd", people: 50, withCalls: false })).toMatchObject({
      amounts: { calls: 0 },
      total: 27_800,
    });
  });

  it("costs one person alone nothing", () => {
    expect(estimateTeamMonth({ currency: "usd", people: 1, withCalls: true })).toMatchObject({
      amounts: { team: 0 },
      total: 0,
    });
  });
});
