import fixtures from "@zoonk/core/fixtures/goal-next.json";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { assert, describe, expect, it } from "vitest";
import {
  type GoalNextStudy,
  countSetStops,
  getNextStops,
  getSetLine,
  getSetRows,
  getUpNext,
} from "./set-stops";

function read(name: keyof typeof fixtures): GoalNextStudy {
  const next = goalNextSchema.parse(fixtures[name]);

  if (next.status !== "study") {
    throw new Error(`${name} has no block`);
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

describe(countSetStops, () => {
  it("leaves a skipped stop out of the count", () => {
    const next = withSkippedLast(read("review-next"));

    expect(countSetStops(next.block.stops)).toStrictEqual({ done: 2, total: 2 });
  });
});

describe(getSetRows, () => {
  it("puts the day's review after the stop it follows", () => {
    expect(getSetRows(read("mid-block-review-later")).map(({ kind }) => kind)).toStrictEqual([
      "lesson",
      "lesson",
      "review",
      "lesson",
    ]);
  });

  it("puts a review that follows no stop first", () => {
    const next = read("mid-block-review-later");
    const review = next.review && { ...next.review, afterKey: null };

    expect(getSetRows({ ...next, review })[0]?.kind).toBe("review");
  });
});

describe(getUpNext, () => {
  it.each(["dated-mock", "dated-mock-preparing", "dated-mock-finished"] as const)(
    "starts the mock the learner dated in %s",
    (name) => {
      const { mock, next } = readDated(name);

      expect(getUpNext(next)).toStrictEqual(mock);
    },
  );

  it("starts the block's stop while a dated mock waits beside it", () => {
    const dated = read("dated-mock");
    const nextKey = dated.block.stops[1]?.key ?? null;

    expect(getUpNext({ ...dated, nextKey })?.key).toBe(nextKey);
  });

  it.each(["mistakes-waiting", "mistakes-under-way"] as const)(
    "starts a lesson in %s, with the day's mistakes beside it",
    (name) => {
      const next = read(name);

      expect(getUpNext(next)?.kind).toBe("lesson");
      expect(getNextStops(next)).toContain(next.mistakes);
    },
  );

  it("offers the day's mistakes while the next lessons are prepared, never as what's next", () => {
    const { mistakes } = read("mistakes-waiting");
    const preparing = goalNextSchema.parse(fixtures.preparing);
    assert(preparing.status === "preparing");

    expect(getUpNext({ ...preparing, mistakes })).toBeNull();
    expect(getNextStops({ ...preparing, mistakes })).toStrictEqual([mistakes]);
  });

  it("lists the day's mistakes on a finished plan without putting them before its way on", () => {
    const next = goalNextSchema.parse(fixtures["mistakes-finished"]);

    expect(getUpNext(next)).toBeNull();
    expect(getNextStops(next)).toStrictEqual([next.mistakes]);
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
    ]);

    expect(drawLine(read("mid-block-review-later"))).toStrictEqual([
      ["lesson", "done"],
      ["lesson", "next"],
      ["lesson", "later"],
    ]);
  });

  it("draws a dated mock first, and only while it's the stop the screen is about", () => {
    const next = read("dated-mock");

    expect(getSetLine({ next }).map(({ kind, state }) => [kind, state])[0]).toStrictEqual([
      "mock",
      "next",
    ]);

    const study = read("dated-mock");

    expect(
      getSetLine({ next: study, stopKey: study.block.stops[0]?.key }).map(({ kind }) => kind),
    ).not.toContain("mock");
  });

  it("keeps a skipped stop on the line", () => {
    const line = getSetLine({ next: withSkippedLast(read("review-next")) });

    expect(line.at(-1)?.state).toBe("skipped");
  });
});
