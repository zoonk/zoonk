import { describe, expect, it } from "vitest";
import { countDaysOfEach, countPersonDays, splitPeopleCents, toPeopleCents } from "./people-days";

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const JANUARY = { from: day("2027-01-01"), to: day("2027-01-31") };
const FEBRUARY = { from: day("2027-02-01"), to: day("2027-02-28") };
const ALWAYS = { from: day("2026-06-01"), to: null };
const PRICE = 1900;

function bill(month: typeof JANUARY, stays: Parameters<typeof countPersonDays>[0]["stays"]) {
  return toPeopleCents({
    month,
    personCents: PRICE,
    personDays: countPersonDays({ days: month, stays }),
  });
}

describe("a month's people", () => {
  it("costs the price for each person there all month, whatever its length", () => {
    expect(bill(JANUARY, [ALWAYS, ALWAYS])).toBe(2 * PRICE);
    expect(bill(FEBRUARY, [ALWAYS, ALWAYS])).toBe(2 * PRICE);
  });

  it("counts somebody added on the 3rd and taken out on the 9th for those seven days", () => {
    const short = { from: day("2027-01-03"), to: day("2027-01-09") };

    expect(countPersonDays({ days: JANUARY, stays: [ALWAYS, ALWAYS, short] })).toBe(31 * 2 + 7);
  });

  it("counts somebody added and taken out on one day for that day", () => {
    const visit = { from: day("2027-01-20"), to: day("2027-01-20") };

    expect(countPersonDays({ days: JANUARY, stays: [ALWAYS, ALWAYS, visit] })).toBe(31 * 2 + 1);
  });

  it("puts the renewal's day in the new month alone", () => {
    const visit = { from: day("2027-02-01"), to: day("2027-02-01") };
    const stays = [ALWAYS, ALWAYS, visit];

    expect(countPersonDays({ days: JANUARY, stays })).toBe(31 * 2);
    expect(countPersonDays({ days: FEBRUARY, stays })).toBe(28 * 2 + 1);
  });

  it("counts nobody on the days one person was alone", () => {
    const left = { from: day("2026-06-01"), to: day("2027-01-10") };

    expect(countPersonDays({ days: JANUARY, stays: [ALWAYS, left] })).toBe(10 * 2);
    expect(bill(FEBRUARY, [ALWAYS, left])).toBe(0);
  });

  it("splits into each person's days, to the cent, with the whole price for a whole month", () => {
    const stays = [
      ALWAYS,
      ALWAYS,
      { from: day("2027-01-03"), to: day("2027-01-09") },
      { from: day("2027-01-20"), to: day("2027-01-20") },
      { from: day("2027-01-22"), to: null },
      { from: day("2027-01-22"), to: null },
    ];

    const days = countDaysOfEach({ days: JANUARY, stays });
    const split = splitPeopleCents({ days, month: JANUARY, personCents: PRICE });

    expect(days).toStrictEqual([31, 31, 7, 1, 10, 10]);
    expect(split.slice(0, 2)).toStrictEqual([PRICE, PRICE]);
    expect(split.reduce((sum, cents) => sum + cents, 0)).toBe(bill(JANUARY, stays));
  });
});
