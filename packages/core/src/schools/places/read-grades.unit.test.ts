import { describe, expect, it } from "vitest";
import { findPlace } from "./find-place";
import { listGradeNames, readGrades } from "./read-grades";

describe("grades as a list says them", () => {
  it.each([
    ["US", "6", ["6"]],
    ["US", "6-8", ["6", "7", "8"]],
    ["US", "6 to 8", ["6", "7", "8"]],
    ["US", "Grades 6-8", ["6", "7", "8"]],
    ["US", "6, 7", ["6", "7"]],
    ["US", "6/8", ["6", "8"]],
    ["US", "K-2", ["K", "1", "2"]],
    ["US", "5th grade", ["5"]],
    ["BR", "6º ao 9º", ["6", "7", "8", "9"]],
    ["BR", "6º, 7º e 8º ano", ["6", "7", "8"]],
    ["BR", "6º ano", ["6"]],
  ])("reads %s %j whole", (code, typed, keys) => {
    const grades = listGradeNames(findPlace({ code }).stages);

    expect(readGrades({ grades, typed })).toStrictEqual(keys);
  });

  // Read as the one grade we know, the others would lose what the school wrote for them.
  it.each(["6, 7 and 45", "6-Oak", "8-6", "6, Oak", "6-7-8"])("asks about %j", (typed) => {
    const grades = listGradeNames(findPlace({ code: "US" }).stages);

    expect(readGrades({ grades, typed })).toBeNull();
  });
});
