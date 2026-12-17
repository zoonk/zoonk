import fixtures from "@zoonk/core/fixtures/goal-next.json";
import { type GoalNext, goalNextSchema } from "@zoonk/core/sets/set-contract";
import { describe, expect, it } from "vitest";
import { keepShownStops } from "./reveal-stops";

type SetNext = Extract<GoalNext, { status: "set" }>;

function read(): SetNext {
  const next = goalNextSchema.parse(fixtures["lesson-under-way"]);

  if (next.status !== "set") {
    throw new Error("The fixture has no set");
  }

  return next;
}

function withStops(next: SetNext, stops: SetNext["set"]["stops"]): SetNext {
  return { ...next, set: { ...next.set, stops } };
}

describe(keepShownStops, () => {
  it("keeps the stops first shown and takes each one's latest state", () => {
    const full = read();
    const [first, second] = full.set.stops;

    if (!first || !second) {
      throw new Error("The fixture needs two stops");
    }

    const shown = withStops(full, [first, { ...second, wait: "writing" }]);
    const kept = keepShownStops(shown, full);

    expect(kept?.status === "set" && kept.set.stops).toStrictEqual([first, second]);
  });

  it("shows the first set once one arrives, and keeps it over a read without one", () => {
    const set = read();

    expect(keepShownStops({ datedMock: null, status: "preparing", writing: false }, set)).toBe(set);
    expect(keepShownStops(set, { datedMock: null, status: "preparing", writing: false })).toBe(set);
  });
});
