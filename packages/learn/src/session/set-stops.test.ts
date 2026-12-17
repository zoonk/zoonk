import fixtures from "@zoonk/core/fixtures/goal-next.json";
import { goalNextSchema } from "@zoonk/core/sets/set-contract";
import { describe, expect, it } from "vitest";
import {
  type GoalNextSet,
  countSetStops,
  getSetLine,
  getSetMeterParts,
  getSetRows,
  getUpNext,
} from "./set-stops";

function read(name: keyof typeof fixtures): GoalNextSet {
  const next = goalNextSchema.parse(fixtures[name]);

  if (next.status !== "set") {
    throw new Error(`${name} has no set`);
  }

  return next;
}

function readDated(name: "dated-mock" | "dated-mock-finished" | "dated-mock-preparing") {
  const next = goalNextSchema.parse(fixtures[name]);

  if (!next.datedMock) {
    throw new Error(`${name} has no dated mock`);
  }

  return { mock: next.datedMock, next };
}

function withSkippedLast(next: GoalNextSet): GoalNextSet {
  const last = next.set.stops.length - 1;

  return {
    ...next,
    set: {
      ...next.set,
      stops: next.set.stops.map((stop, index) =>
        index === last ? { ...stop, status: "skipped" } : stop,
      ),
    },
  };
}

function drawLine(next: GoalNextSet) {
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

  it("keeps the set's place while the day's review comes next, and gives the review no part", () => {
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
    const [started, ...held] = next.set.stops;

    if (!started) {
      throw new Error("Expected a lesson already started");
    }

    const parts = getSetMeterParts({
      nextKey: review.nextKey,
      set: { ...next.set, stops: [...held, started] },
    });

    expect(parts.find((part) => part.state === "current")?.id).toBe(started.key);
  });

  it("leaves a skipped stop out of the meter and its count", () => {
    const next = withSkippedLast(read("review-next"));

    expect(getSetMeterParts(next)).toHaveLength(3);
    expect(countSetStops(next.set.stops)).toStrictEqual({ done: 2, total: 3 });
  });
});

describe(getSetRows, () => {
  it("puts the day's review after the stop it follows", () => {
    expect(getSetRows(read("mid-set-review-later")).map(({ kind }) => kind)).toStrictEqual([
      "lesson",
      "lesson",
      "review",
      "lesson",
      "practice",
    ]);
  });

  it("puts a review that follows no stop first", () => {
    const next = read("mid-set-review-later");
    const review = next.review && { ...next.review, afterKey: null };

    expect(getSetRows({ ...next, review })[0]?.kind).toBe("review");
  });
});

describe(getUpNext, () => {
  it.each(["dated-mock", "dated-mock-preparing", "dated-mock-finished"] as const)(
    "starts the mock the learner dated with its own id in %s",
    (name) => {
      const { mock, next } = readDated(name);

      expect(getUpNext(next)).toStrictEqual({ setId: mock.turnId, stop: mock });
    },
  );

  it("starts a set's stop with the set's id while a dated mock waits beside it", () => {
    const { nextKey } = read("mid-set-review-later");
    const next = { ...read("dated-mock"), nextKey };

    expect(getUpNext(next)?.setId).toBe(next.set.id);
  });

  it("has nothing next while lessons are prepared and no mock is due", () => {
    expect(getUpNext(goalNextSchema.parse(fixtures.preparing))).toBeNull();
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

    expect(drawLine(read("mid-set-review-later"))).toStrictEqual([
      ["lesson", "done"],
      ["lesson", "next"],
      ["lesson", "later"],
      ["practice", "later"],
    ]);
  });

  it("draws a dated mock first, and only while it's the stop the screen is about", () => {
    const { next } = readDated("dated-mock");

    expect(getSetLine({ next }).map(({ kind, state }) => [kind, state])[0]).toStrictEqual([
      "mock",
      "next",
    ]);

    expect(
      getSetLine({ next, stopKey: read("mid-set-review-later").nextKey }).map(({ kind }) => kind),
    ).not.toContain("mock");
  });

  it("keeps a skipped stop on the line", () => {
    const line = getSetLine({ next: withSkippedLast(read("review-next")) });

    expect(line.at(-1)?.state).toBe("skipped");
  });
});
