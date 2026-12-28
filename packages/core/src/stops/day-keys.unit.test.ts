import { describe, expect, it } from "vitest";
import { readMistakesKeyDate, readReviewKeyDate } from "./day-keys";

describe(readReviewKeyDate, () => {
  it("reads the date only from a review's key", () => {
    expect(readReviewKeyDate("review:2026-12-10")).toBe("2026-12-10");
    expect(readReviewKeyDate("review:yesterday")).toBeNull();
    expect(readReviewKeyDate("practice:lesson:1")).toBeNull();
  });
});

describe(readMistakesKeyDate, () => {
  it("reads no date from the stage an earlier release's key carries", () => {
    expect(readMistakesKeyDate("mistakes:2026-12-10")).toBe("2026-12-10");
    expect(readMistakesKeyDate("mistakes:3")).toBeNull();
  });
});
