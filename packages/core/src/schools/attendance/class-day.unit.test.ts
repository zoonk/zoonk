import { describe, expect, it } from "vitest";
import { pickClassDay } from "./expected-students";

const YEAR = {
  endsOn: new Date("2028-06-02"),
  startsOn: new Date("2027-08-23"),
  state: "open",
} as const;

const on = (now: string, year: Parameters<typeof pickClassDay>[0]["year"] = YEAR) =>
  pickClassDay({ now: new Date(now), timeZone: "America/Los_Angeles", year })
    .toISOString()
    .slice(0, "YYYY-MM-DD".length);

describe("the day a class is read on", () => {
  it("is the first one while its teacher gets ready, so nobody finds an empty class", () => {
    expect(on("2027-08-18T16:00:00Z")).toBe("2027-08-23");
  });

  it("is today while the year runs, by the school's own clock", () => {
    expect(on("2027-10-06T03:00:00Z")).toBe("2027-10-05");
  });

  it("is the last one once the year is over, or closed early", () => {
    expect(on("2028-07-01T16:00:00Z")).toBe("2028-06-02");
    expect(on("2028-05-20T16:00:00Z", { ...YEAR, state: "closed" })).toBe("2028-06-02");
  });
});
