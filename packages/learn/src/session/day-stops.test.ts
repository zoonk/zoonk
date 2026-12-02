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
      next: 2,
      stops: [
        { done: true, kind: "review" },
        { done: true, kind: "lesson" },
        { done: false, kind: "lesson" },
        { done: false, kind: "practice" },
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

    expect(day.stops).toHaveLength(2);
    expect(day.next).toBe(1);
  });

  it("has no next stop once the day has none left", () => {
    const day = getDayStops({
      blocks: [step({ position: 0, status: "completed" })],
      nextPosition: null,
    });

    expect(day).toMatchObject({ done: 1, next: -1 });
  });
});
