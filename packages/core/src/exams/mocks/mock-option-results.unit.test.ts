import { describe, expect, it } from "vitest";
import { type MockShape } from "./mock-contract";
import { getOptionLastPercent } from "./mock-option-results";

function area(name: string, correct: number, total: number) {
  return { correct, name, total };
}

function sat({
  areas = [],
  correct = 0,
  points = null,
  shape,
  total = 0,
}: {
  areas?: ReturnType<typeof area>[];
  correct?: number;
  points?: { asked: number; earned: number } | null;
  shape: MockShape | null;
  total?: number;
}) {
  return { result: { areas, correct, points, total }, shape };
}

const FULL = { area: null, day: null, kind: "full" } as const;
const OBJECTIVE = { area: null, day: null, kind: "objective" } as const;
const ETHICS = { area: "Ethics", areas: ["Ethics"], day: null, kind: "area" } as const;

describe(getOptionLastPercent, () => {
  it("is absent before the learner sat the option", () => {
    const mocks = [sat({ correct: 5, shape: OBJECTIVE, total: 10 })];

    expect(getOptionLastPercent({ mocks, option: { ...FULL, areas: [] } })).toBeUndefined();
    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBeUndefined();
  });

  it("takes a test's from its latest sitting, never from another test's", () => {
    const mocks = [
      sat({ correct: 9, shape: FULL, total: 10 }),
      sat({ correct: 7, shape: OBJECTIVE, total: 10 }),
      sat({ correct: 2, shape: OBJECTIVE, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: { ...OBJECTIVE, areas: [] } })).toBe(70);
  });

  it("takes a subject's from the latest mock that asked it, the whole exam included", () => {
    const mocks = [
      sat({ areas: [area("Law", 1, 8)], shape: { ...ETHICS, area: "Law" } }),
      sat({ areas: [area("Ethics", 4, 10), area("Law", 8, 8)], shape: FULL }),
      sat({ areas: [area("Ethics", 9, 10)], shape: ETHICS }),
    ];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBe(40);
  });

  it("leaves out a mock the plan scheduled, which asks only part of each subject", () => {
    const mocks = [sat({ areas: [area("Ethics", 1, 2)], correct: 1, shape: null, total: 2 })];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBeUndefined();
  });

  it("counts the exam's points where it has them, a penalty never below zero", () => {
    const penalized = sat({ correct: 6, points: { asked: 10, earned: 2 }, shape: FULL, total: 10 });
    const sunk = sat({ correct: 3, points: { asked: 10, earned: -4 }, shape: FULL, total: 10 });
    const option = { ...FULL, areas: [] };

    expect(getOptionLastPercent({ mocks: [penalized], option })).toBe(20);
    expect(getOptionLastPercent({ mocks: [sunk], option })).toBe(0);
  });

  it("has nothing to show for a written test, graded outside its result", () => {
    const written = { area: null, day: null, kind: "written" } as const;
    const mocks = [sat({ shape: written })];

    expect(getOptionLastPercent({ mocks, option: { ...written, areas: [] } })).toBeUndefined();
  });
});
