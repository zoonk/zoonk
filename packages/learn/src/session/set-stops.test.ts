import fixtures from "@zoonk/core/fixtures/goal-next.json";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { describe, expect, it } from "vitest";
import {
  type GoalNextStudy,
  countSetStops,
  getSetLine,
  getSetMeterParts,
  getSetRows,
} from "./set-stops";

function read(name: keyof typeof fixtures): GoalNextStudy {
  const next = goalNextSchema.parse(fixtures[name]);

  if (next.status !== "study") {
    throw new Error(`${name} has no block`);
  }

  return next;
}

function withSkippedLast(next: GoalNextStudy): GoalNextStudy {
  const last = next.block.stops.length - 1;

  return {
    ...next,
    block: {
      ...next.block,
      stops: next.block.stops.map((stop, index) =>
        index === last ? { ...stop, status: "skipped" } : stop,
      ),
    },
  };
}

function drawLine(next: GoalNextStudy) {
  return getSetLine({ next }).map(({ kind, state }) => [kind, state]);
}

describe(getSetMeterParts, () => {
  it("fills the stop under way as far as it's answered, and a known lesson whole", () => {
    expect(
      getSetMeterParts(read("lesson-under-way")).map(({ share, state }) => [state, share]),
    ).toStrictEqual([
      ["done", undefined],
      ["done", undefined],
      ["current", 0.5],
      ["ahead", undefined],
    ]);
  });

  it("keeps the block's place while the day's review comes next, and gives the review no part", () => {
    expect(getSetMeterParts(read("review-next")).map(({ state }) => state)).toStrictEqual([
      "done",
      "done",
      "current",
      "ahead",
    ]);
  });

  it("points past a held lesson to the one a learner can continue after Review", () => {
    const next = read("lesson-held");
    const review = read("review-next");
    const [started, ...held] = next.block.stops;

    if (!started) {
      throw new Error("Expected a lesson already started");
    }

    const parts = getSetMeterParts({
      block: { ...next.block, stops: [...held, started] },
      nextKey: review.nextKey,
    });

    expect(parts.find((part) => part.state === "current")?.id).toBe(started.key);
  });

  it("leaves a skipped stop out of the meter and its count", () => {
    const next = withSkippedLast(read("review-next"));

    expect(getSetMeterParts(next)).toHaveLength(3);
    expect(countSetStops(next.block.stops)).toStrictEqual({ done: 2, total: 3 });
  });
});

describe(getSetRows, () => {
  it("puts the day's review after the stop it follows", () => {
    expect(getSetRows(read("mid-block-review-later")).map(({ kind }) => kind)).toStrictEqual([
      "lesson",
      "lesson",
      "review",
      "lesson",
      "practice",
    ]);
  });

  it("puts a review that follows no stop first", () => {
    const next = read("mid-block-review-later");
    const review = next.review && { ...next.review, afterKey: null };

    expect(getSetRows({ ...next, review })[0]?.kind).toBe("review");
  });
});

describe(getSetLine, () => {
  it("draws the review only while it's the stop the screen is about", () => {
    expect(drawLine(read("review-next"))).toStrictEqual([
      ["lesson", "done"],
      ["lesson", "done"],
      ["review", "next"],
      ["lesson", "later"],
      ["practice", "later"],
    ]);

    expect(drawLine(read("mid-block-review-later"))).toStrictEqual([
      ["lesson", "done"],
      ["lesson", "next"],
      ["lesson", "later"],
      ["practice", "later"],
    ]);
  });

  it("keeps a skipped stop on the line", () => {
    const line = getSetLine({ next: withSkippedLast(read("review-next")) });

    expect(line.at(-1)?.state).toBe("skipped");
  });
});
