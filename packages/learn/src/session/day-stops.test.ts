import { describe, expect, it } from "vitest";
import { getDayStops } from "./day-stops";
import { type StudyBlock } from "./session-types";

type Step = Parameters<typeof getDayStops>[0]["blocks"][number];

function step(fields: Pick<Step, "position" | "status"> & { kind?: StudyBlock["kind"] }): Step {
  return {
    checkpoint: null,
    kind: "learn",
    maps: null,
    mistakesOnly: false,
    patternId: null,
    screen: "session",
    ...fields,
  };
}

describe(getDayStops, () => {
  it("draws the day in order with the next stop's place and how many are done", () => {
    const day = getDayStops({
      blocks: [
        step({ kind: "review", position: 0, status: "completed" }),
        step({ position: 1, status: "completed" }),
        step({ position: 2, status: "pending" }),
        step({ kind: "practice", position: 3, status: "pending" }),
      ],
      nextPosition: 2,
    });

    expect(day).toStrictEqual({
      done: 2,
      stops: [
        { kind: "review", state: "done" },
        { kind: "lesson", state: "done" },
        { kind: "lesson", state: "next" },
        { kind: "practice", state: "later" },
      ],
    });
  });

  it("leaves a skipped step off the line, so the next stop keeps its place among the rest", () => {
    const day = getDayStops({
      blocks: [
        step({ position: 0, status: "completed" }),
        step({ kind: "review", position: 1, status: "skipped" }),
        step({ kind: "practice", position: 2, status: "pending" }),
      ],
      nextPosition: 2,
    });

    expect(day.stops.map(({ state }) => state)).toStrictEqual(["done", "next"]);
  });
});
