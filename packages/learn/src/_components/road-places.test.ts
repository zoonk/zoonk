import { describe, expect, it } from "vitest";
import { type RoadStage, getRoadPlaces } from "./road-places";

const CLOSES_EVERY = 3;

function getState(isDone: boolean, isNow: boolean) {
  if (isDone) {
    return "done";
  }

  return isNow ? "now" : "ahead";
}

/** Stages `from` to `to`, a closer after every third; `at` is the learner's, `turn` when its closer is next. */
function road({
  at,
  from,
  to,
  turn = false,
}: Record<"at" | "from" | "to", number> & { turn?: boolean }) {
  return Array.from({ length: to - from + 1 }, (_, index): RoadStage => {
    const number = from + index;
    const isDone = number < at || (turn && number === at);

    return {
      closer:
        number % CLOSES_EVERY === 0
          ? {
              kind: "trickster",
              planItemId: null,
              state: getState(number < at, turn && number === at),
            }
          : null,
      id: number,
      number,
      state: getState(isDone, number === at),
      title: `Stage ${number}`,
    };
  });
}

function draw({ buddy, flag, places }: ReturnType<typeof getRoadPlaces>) {
  const marks = places.map(({ kind, offset, stage }) => ({
    name: kind === "closer" ? "x" : String(stage.number),
    offset,
  }));

  return [
    ...marks,
    ...(buddy && buddy.on !== "stage"
      ? [{ name: `buddy on ${buddy.on}`, offset: buddy.offset }]
      : []),
    ...(flag === null ? [] : [{ name: "flag", offset: flag }]),
  ]
    .toSorted((one, other) => one.offset - other.offset)
    .map(({ name, offset }) => `${offset}:${name}`)
    .join(" ");
}

describe(getRoadPlaces, () => {
  it("centers on the learner's stage, a closer taking a place like any stage", () => {
    const places = getRoadPlaces({ stages: road({ at: 11, from: 9, to: 13 }), total: 28 });

    expect(draw(places)).toBe("-3:9 -2:x -1:10 0:11 1:12 2:x 3:13");
    expect(places).toMatchObject({ buddy: { offset: 0, on: "stage" }, reached: 0, starts: false });
  });

  it("gives the buddy a place of its own in front of a closer whose turn it is", () => {
    const places = getRoadPlaces({
      stages: road({ at: 12, from: 10, to: 13, turn: true }),
      total: 28,
    });

    expect(draw(places)).toBe("-3:10 -2:11 -1:12 0:buddy on road 1:x 2:13");
    expect(places.reached).toBe(0);
  });

  it("centers on the stage looked at and keeps the buddy and the blue where the learner is", () => {
    const stages = road({ at: 11, from: 9, to: 13 });

    expect(getRoadPlaces({ seen: 12, stages, total: 28 })).toMatchObject({
      buddy: { offset: -1, on: "stage" },
      reached: -1,
    });

    expect(getRoadPlaces({ seen: 9, stages, total: 28 }).reached).toBe(3);
  });

  it("ends at the flag right after the plan's last place, and nowhere before it's sent", () => {
    expect(draw(getRoadPlaces({ stages: road({ at: 11, from: 10, to: 12 }), total: 12 }))).toBe(
      "-1:10 0:11 1:12 2:x 3:flag",
    );

    expect(
      getRoadPlaces({ stages: road({ at: 11, from: 10, to: 12 }), total: 13 }).flag,
    ).toBeNull();
  });

  it("stands the buddy beside the flag, the blue all the way, once every stage and closer is done", () => {
    const places = getRoadPlaces({ stages: road({ at: 13, from: 11, to: 12 }), total: 12 });

    expect(places.reached).toBe(Infinity);
    expect(draw(places)).toBe("-3:11 -2:12 -1:x 0:buddy on flag 0:flag");
  });

  it("stands the buddy beside the flag past a fight they put off", () => {
    const stages = road({ at: 13, from: 11, to: 12 }).map((stage) => ({
      ...stage,
      closer: stage.closer && { ...stage.closer, state: "ahead" as const },
    }));

    expect(draw(getRoadPlaces({ stages, total: 12 }))).toBe(
      "-3:11 -2:12 -1:x 0:buddy on flag 0:flag",
    );
  });

  it("runs no blue to a stage finished ahead of a learner who isn't among the ones sent", () => {
    const stages = road({ at: 5, from: 12, to: 16 }).map((stage) =>
      stage.number === 14 ? { ...stage, state: "done" as const } : stage,
    );

    expect(getRoadPlaces({ seen: 14, stages, total: 28 })).toMatchObject({
      buddy: null,
      reached: null,
    });
  });

  it("runs the blue all along the stages behind the learner, and along none ahead", () => {
    expect(
      getRoadPlaces({ seen: 4, stages: road({ at: 11, from: 4, to: 5 }), total: 28 }),
    ).toMatchObject({ buddy: null, reached: Infinity });

    expect(
      getRoadPlaces({ seen: 20, stages: road({ at: 11, from: 20, to: 20 }), total: 28 }).reached,
    ).toBeNull();
  });
});
