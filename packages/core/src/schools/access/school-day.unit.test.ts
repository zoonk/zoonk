import { describe, expect, it } from "vitest";
import { pickPlaceNow } from "./school-day";

const THIS = { endsOn: new Date("2026-12-18"), name: "6A", startsOn: new Date("2026-02-02") };

const NEXT = { endsOn: null, name: "7A", startsOn: new Date("2027-02-01") };

describe("the class a child is in while two years are open", () => {
  it.each([
    ["before this one ends", "2026-11-30", "6A"],
    ["on the holidays between them", "2027-01-10", "6A"],
    ["from the first day of the next", "2027-02-01", "7A"],
  ])("is theirs %s", (_when, day, name) => {
    expect(pickPlaceNow([NEXT, THIS], new Date(day))?.name).toBe(name);
  });
});
