import { describe, expect, it } from "vitest";
import { getDailyTimes } from "./daily-times";

describe(getDailyTimes, () => {
  it("keeps a time shown off the steps in order", () => {
    expect(getDailyTimes(35, null).slice(0, 6)).toStrictEqual([5, 10, 15, 30, 35, 45]);
  });

  it("still shows a goal's own time saved above 8 hours, and nothing else above it", () => {
    expect(getDailyTimes(600, 240).filter((minutes) => minutes > 480)).toStrictEqual([600]);
  });
});
