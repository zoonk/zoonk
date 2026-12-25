import { describe, expect, it } from "vitest";
import { type MockShape } from "./mock-contract";
import { getOptionLastPercent } from "./mock-option-results";

function sat({
  correct = 0,
  net = null,
  points = null,
  shape,
  total = 0,
}: {
  correct?: number;
  net?: { net: number } | null;
  points?: { asked: number; earned: number } | null;
  shape: MockShape | null;
  total?: number;
}) {
  const scoring = net ? ("net" as const) : ("raw" as const);
  return { result: { correct, net, points, scoring, total }, shape };
}

const FULL = { area: null, day: null, kind: "full" } as const;
const OBJECTIVE = { area: null, day: null, kind: "objective" } as const;
const ETHICS = { area: "Ethics", day: null, kind: "area" } as const;

describe(getOptionLastPercent, () => {
  it("is absent before the learner sat the option, whatever else they sat", () => {
    const mocks = [
      sat({ correct: 5, shape: OBJECTIVE, total: 10 }),
      sat({ correct: 9, shape: { ...ETHICS, area: "Law" }, total: 10 }),
      sat({ correct: 9, shape: null, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: FULL })).toBeUndefined();
    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBeUndefined();
  });

  it("takes its latest sitting, never another test's or another day's", () => {
    const mocks = [
      sat({ correct: 9, shape: FULL, total: 10 }),
      sat({ correct: 8, shape: { ...OBJECTIVE, day: 2 }, total: 10 }),
      sat({ correct: 7, shape: OBJECTIVE, total: 10 }),
      sat({ correct: 2, shape: OBJECTIVE, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: OBJECTIVE })).toBe(70);
  });

  it("counts a subject's whole sitting", () => {
    const mocks = [sat({ correct: 4, shape: ETHICS, total: 5 })];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBe(80);
  });

  it("counts the net score where wrong answers cancel right ones", () => {
    const mocks = [sat({ correct: 12, net: { net: 4 }, shape: FULL, total: 20 })];

    expect(getOptionLastPercent({ mocks, option: FULL })).toBe(20);
  });

  it("counts the exam's points where it has them, a penalty never below zero", () => {
    const penalized = sat({ correct: 6, points: { asked: 10, earned: 2 }, shape: FULL, total: 10 });
    const sunk = sat({ correct: 3, points: { asked: 10, earned: -4 }, shape: FULL, total: 10 });

    expect(getOptionLastPercent({ mocks: [penalized], option: FULL })).toBe(20);
    expect(getOptionLastPercent({ mocks: [sunk], option: FULL })).toBe(0);
  });

  it("has nothing to show for a written test, graded outside its result", () => {
    const written = { area: null, day: null, kind: "written" } as const;

    expect(
      getOptionLastPercent({ mocks: [sat({ shape: written })], option: written }),
    ).toBeUndefined();
  });
});
