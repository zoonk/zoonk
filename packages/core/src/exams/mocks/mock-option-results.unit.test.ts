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
  return { result: { areas, correct, net: null, points, scoring: "raw" as const, total }, shape };
}

const FULL = { area: null, day: null, kind: "full" } as const;
const OBJECTIVE = { area: null, day: null, kind: "objective" } as const;
const ETHICS_MOCK = { area: "Public ethics", day: null, kind: "area" } as const;
const ETHICS = { ...ETHICS_MOCK, areas: ["Ethics"], questions: 10 };
const WHOLE = { areas: [], questions: 170 };

describe(getOptionLastPercent, () => {
  it("is absent before the learner sat the option", () => {
    const mocks = [sat({ correct: 5, shape: OBJECTIVE, total: 10 })];

    expect(getOptionLastPercent({ mocks, option: { ...FULL, ...WHOLE } })).toBeUndefined();
    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBeUndefined();
  });

  it("takes a test's from its latest sitting, never from another test's or another day's", () => {
    const mocks = [
      sat({ correct: 9, shape: FULL, total: 10 }),
      sat({ correct: 8, shape: { ...OBJECTIVE, day: 2 }, total: 10 }),
      sat({ correct: 7, shape: OBJECTIVE, total: 10 }),
      sat({ correct: 2, shape: OBJECTIVE, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: { ...OBJECTIVE, ...WHOLE } })).toBe(70);
  });

  it("takes a subject's from a later mock that asked the whole subject", () => {
    const mocks = [
      sat({ areas: [area("Ethics", 4, 10), area("Law", 8, 8)], shape: FULL }),
      sat({ areas: [area("Ethics", 9, 10)], correct: 9, shape: ETHICS_MOCK, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBe(40);
  });

  it("keeps a subject's own sitting when a later day asked only part of the subject", () => {
    const mocks = [
      sat({ areas: [area("Ethics", 5, 5)], shape: { ...FULL, day: 2 } }),
      sat({ areas: [area("Ethics", 6, 10)], correct: 6, shape: ETHICS_MOCK, total: 10 }),
    ];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBe(60);
    expect(getOptionLastPercent({ mocks: mocks.slice(0, 1), option: ETHICS })).toBeUndefined();
  });

  it("counts a subject's whole sitting when its result names two areas", () => {
    const mocks = [
      sat({
        areas: [area("Ethics", 4, 4), area("Spanish", 0, 1)],
        correct: 4,
        shape: ETHICS_MOCK,
        total: 5,
      }),
    ];

    expect(getOptionLastPercent({ mocks, option: { ...ETHICS, questions: 5 } })).toBe(80);
  });

  it("leaves out a mock the plan scheduled, which asks only part of each subject", () => {
    const mocks = [sat({ areas: [area("Ethics", 9, 10)], correct: 9, shape: null, total: 10 })];

    expect(getOptionLastPercent({ mocks, option: ETHICS })).toBeUndefined();
  });

  it("counts the exam's points where it has them, a penalty never below zero", () => {
    const penalized = sat({ correct: 6, points: { asked: 10, earned: 2 }, shape: FULL, total: 10 });
    const sunk = sat({ correct: 3, points: { asked: 10, earned: -4 }, shape: FULL, total: 10 });
    const option = { ...FULL, ...WHOLE };

    expect(getOptionLastPercent({ mocks: [penalized], option })).toBe(20);
    expect(getOptionLastPercent({ mocks: [sunk], option })).toBe(0);
  });

  it("has nothing to show for a written test, graded outside its result", () => {
    const written = { area: null, day: null, kind: "written" } as const;
    const mocks = [sat({ shape: written })];

    expect(getOptionLastPercent({ mocks, option: { ...written, ...WHOLE } })).toBeUndefined();
  });
});
