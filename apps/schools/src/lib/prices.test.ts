import { describe, expect, it } from "vitest";
import { getYearPrice } from "./prices";

describe(getYearPrice, () => {
  it.each([
    { bill: 10_800, place: "us", plan: "lessons", student: 36, students: 300 },
    { bill: 120_000, place: "us", plan: "lessons", student: 24, students: 5000 },
    { bill: 40_000, place: "us", plan: "school", student: 8, students: 5000 },
    { bill: 54_000, place: "br-private", plan: "lessons", student: 180, students: 300 },
    { bill: 450_000, place: "br-public", plan: "lessons", student: 90, students: 5000 },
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
