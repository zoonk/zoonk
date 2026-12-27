import { describe, expect, it } from "vitest";
import { checkDrawing } from "./check-drawing";
import { type Stage } from "./page/open-stage";
import { recordDrawing } from "./program/record-drawing";

function notAsked(): never {
  throw new Error("The check asked for something this test doesn't lay out");
}

/** Core's tests have no browser in CI, so this lays out the one circle by its `cx`. */
const stage: Stage = {
  flatten: notAsked,
  hints: notAsked,
  measure: () => Promise.resolve([]),
  middles: (markups) =>
    Promise.resolve(
      markups.map((markup) => [Number(/cx="(?<cx>\d+)"/u.exec(markup)?.groups?.cx), 0]),
    ),
  shoot: notAsked,
};

function ballProgram(place: string): string {
  return `tool({
    act: { label: "Drop", film: () => [{ ms: 100 }] },
    cases: [{ at: 0 }, { at: 1 }],
    draw: ({ at }) => <svg><circle id="ball" cx={${place}} r={5} /><text>{at}</text></svg>,
    moves: () => [{ id: "ball", stops: [0, 1].map((at) => ({ says: "stop " + at, to: { at } })) }],
    result: ({ at }) => ({ at }),
    start: { at: 0 },
    tries: [{ at: 0 }],
  });`;
}

async function brokenIn(place: string): Promise<string[]> {
  const drawing = await recordDrawing(ballProgram(place));
  const { broken } = await checkDrawing({ cases: 2, drawing, stage });
  return broken;
}

describe(checkDrawing, () => {
  it("refuses a drawing whose dragged thing stays where it is", async () => {
    await expect(brokenIn("50")).resolves.toStrictEqual([
      expect.stringContaining("“ball” is dragged, and at “stop 0” and “stop 1” it's in the same"),
    ]);

    await expect(brokenIn("50 + at * 40")).resolves.toStrictEqual([]);
  });
});
