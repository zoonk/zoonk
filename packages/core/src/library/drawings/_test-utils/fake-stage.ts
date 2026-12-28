import { type Stage } from "../page/open-stage";

const FLOOR = 20;

function sizeIn(markup: string, name: string): number {
  return Number(new RegExp(`${name}="(?<size>[\\d.]+)"`, "u").exec(markup)?.groups?.size);
}

function flatBall(markup: string) {
  const size = sizeIn(markup, "r") * 2;
  const area = { height: size, width: size, x: sizeIn(markup, "cx"), y: FLOOR };

  return {
    height: 80,
    problems: [],
    shapes: [{ ...area, fill: "#ff0000ff", id: "ball", kind: "box" as const }],
    spots: { ball: { ...area, round: 5 } },
  };
}

/** Core's tests have no browser in CI, so this lays out the one ball of `ballProgram` by its numbers. */
export const fakeStage: Stage = {
  flatten: (markups) =>
    Promise.resolve(markups.map((markup) => ({ day: flatBall(markup), night: flatBall(markup) }))),
  hints: () => Promise.resolve([]),
  measure: () => Promise.resolve([]),
  middles: (markups) => Promise.resolve(markups.map((markup) => [sizeIn(markup, "cx"), FLOOR])),
  shoot: () => Promise.resolve(Buffer.from("picture")),
};
