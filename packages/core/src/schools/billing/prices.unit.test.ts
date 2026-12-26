import { describe, expect, it } from "vitest";
import { getPricePlace, getYearPrice } from "./prices";

describe(getYearPrice, () => {
  it.each([
    { bill: 10_800, place: "us", plan: "schoolAndLessons", student: 36, students: 300 },
    { bill: 120_000, place: "us", plan: "schoolAndLessons", student: 24, students: 5000 },
    { bill: 40_000, place: "us", plan: "school", student: 8, students: 5000 },
    { bill: 54_000, place: "br-private", plan: "schoolAndLessons", student: 180, students: 300 },
    { bill: 450_000, place: "br-public", plan: "schoolAndLessons", student: 90, students: 5000 },
    { bill: 180_000, place: "br-public", plan: "school", student: 36, students: 5000 },
  ] as const)(
    "bills $students students in $place $bill a year for $plan",
    ({ bill, place, plan, student, students }) => {
      expect(getYearPrice({ place, plan, students })).toMatchObject({
        bill,
        isSmallest: false,
        student,
      });
    },
  );

  it("never quotes a small school under the smallest bill", () => {
    expect(getYearPrice({ place: "us", plan: "school", students: 50 })).toMatchObject({
      bill: 1200,
      isSmallest: true,
    });
  });
});

describe(getPricePlace, () => {
  it.each([
    { isPublic: true, place: "US-OR", priced: "us" },
    { isPublic: true, place: "BR-SC", priced: "br-public" },
    { isPublic: null, place: "BR", priced: "br-private" },
    { isPublic: false, place: "ZZ", priced: "other" },
  ])("prices a school in $place as $priced", ({ isPublic, place, priced }) => {
    expect(getPricePlace({ isPublic, place })).toBe(priced);
  });
});
