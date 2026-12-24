import { describe, expect, it } from "vitest";
import { countPersonDays, toPeopleCents } from "./people-days";

const day = (value: string) => new Date(`${value}T00:00:00Z`);

const JANUARY = {
  endsAt: new Date("2027-02-01T15:20:00Z"),
  startsAt: new Date("2027-01-01T15:20:00Z"),
};

const FEBRUARY = { endsAt: new Date("2027-03-01T15:20:00Z"), startsAt: JANUARY.endsAt };
const ALWAYS = { from: day("2026-06-01"), to: null };
const PRICE = 1900;

function bill(month: typeof JANUARY, stays: Parameters<typeof countPersonDays>[0]["stays"]) {
  return toPeopleCents({
    month,
    personCents: PRICE,
    personDays: countPersonDays({ month, stays }),
  });
}

describe("a month's people", () => {
  it("costs the price for each person there all month, whatever its length", () => {
    expect(bill(JANUARY, [ALWAYS, ALWAYS])).toBe(2 * PRICE);
    expect(bill(FEBRUARY, [ALWAYS, ALWAYS])).toBe(2 * PRICE);
  });

  it("counts somebody added on the 3rd and taken out on the 9th for those seven days", () => {
    const short = { from: day("2027-01-03"), to: day("2027-01-09") };

    expect(countPersonDays({ month: JANUARY, stays: [ALWAYS, ALWAYS, short] })).toBe(31 * 2 + 7);
  });

  it("counts somebody added and taken out on one day for that day", () => {
    const visit = { from: day("2027-01-20"), to: day("2027-01-20") };

    expect(countPersonDays({ month: JANUARY, stays: [ALWAYS, ALWAYS, visit] })).toBe(31 * 2 + 1);
  });

  it("puts the renewal's day in the new month alone", () => {
    const visit = { from: day("2027-02-01"), to: day("2027-02-01") };
    const stays = [ALWAYS, ALWAYS, visit];

    expect(countPersonDays({ month: JANUARY, stays })).toBe(31 * 2);
    expect(countPersonDays({ month: FEBRUARY, stays })).toBe(28 * 2 + 1);
  });

  it("counts nobody on the days one person was alone", () => {
    const left = { from: day("2026-06-01"), to: day("2027-01-10") };

    expect(countPersonDays({ month: JANUARY, stays: [ALWAYS, left] })).toBe(10 * 2);
    expect(bill(FEBRUARY, [ALWAYS, left])).toBe(0);
  });

  it("stops on the day the plan ended", () => {
    const until = new Date("2027-01-10T09:00:00Z");

    expect(countPersonDays({ month: JANUARY, stays: [ALWAYS, ALWAYS], until })).toBe(10 * 2);
  });
});
