import { describe, expect, it } from "vitest";
import { getMonthPrice, getPricePlace } from "./prices";

describe(getMonthPrice, () => {
  it.each([
    { bill: 3, place: "us", plan: "school", students: 3 },
    { bill: 900, place: "us", plan: "schoolAndLessons", students: 300 },
    { bill: 15_000, place: "other", plan: "schoolAndLessons", students: 5000 },
    { bill: 75_000, place: "br", plan: "schoolAndLessons", students: 5000 },
  ] as const)(
    "bills $students students in $place $bill a month for $plan, whatever the size",
    ({ bill, place, plan, students }) => {
      expect(getMonthPrice({ place, plan, students }).bill).toBe(bill);
    },
  );
});

describe(getPricePlace, () => {
  it.each([
    { place: "US-OR", priced: "us" },
    { place: "BR-SC", priced: "br" },
    { place: "GB", priced: "gb" },
    { place: "ZZ", priced: "other" },
  ])("prices a school in $place as $priced", ({ place, priced }) => {
    expect(getPricePlace(place)).toBe(priced);
  });
});
