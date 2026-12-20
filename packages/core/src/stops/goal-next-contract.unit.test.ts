import { describe, expect, it } from "vitest";
import fixtures from "../../fixtures/goal-next.json";
import { type GoalNext, goalNextSchema, readReviewKeyDate } from "./goal-next-contract";

function readNextKeys(next: GoalNext) {
  return next.status === "study"
    ? {
        keys: [
          ...(next.datedMock ? [next.datedMock] : []),
          ...(next.mistakes ? [next.mistakes] : []),
          ...next.block.stops,
          ...(next.review ? [next.review] : []),
        ].map((stop) => stop.key),
        nextKey: next.nextKey,
      }
    : { keys: [null], nextKey: null };
}

describe("goal next fixtures", () => {
  it.each(Object.entries(fixtures))("parses %s", (_, fixture) => {
    const next = goalNextSchema.parse(fixture);
    const { keys, nextKey } = readNextKeys(next);

    expect(next).toStrictEqual(fixture);
    expect(keys).toContain(nextKey);
  });
});

describe(readReviewKeyDate, () => {
  it("reads the date only from a review's key", () => {
    expect(readReviewKeyDate("review:2026-12-10")).toBe("2026-12-10");
    expect(readReviewKeyDate("review:yesterday")).toBeNull();
    expect(readReviewKeyDate("practice:lesson:1")).toBeNull();
  });
});
