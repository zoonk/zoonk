import { describe, expect, it } from "vitest";
import { outputCurve, practiceTarget } from "./formula-model";

const variables = [
  { initial: 3, max: 6, min: 2, name: "price" },
  { initial: 10, max: 20, min: 0, name: "cost" },
];

describe(outputCurve, () => {
  it("sweeps one slider with the others held where they are", () => {
    const curve = outputCurve({
      formula: "price * 100 - cost",
      values: { cost: 20, price: 3 },
      variable: variables[0] ?? { initial: 0, max: 1, min: 0, name: "x" },
    });

    expect(curve[0]).toStrictEqual({ x: 2, y: 180 });
    expect(curve.at(-1)).toStrictEqual({ x: 6, y: 580 });
  });
});

describe(practiceTarget, () => {
  const points = [
    { x: 0, y: 0 },
    { x: 2, y: 4 },
    { x: 6, y: 0 },
  ];

  it.each([
    { answer: 2, expected: { x: 1, y: 2 }, isCorrect: false, near: 0 },
    { answer: 2, expected: { x: 4, y: 2 }, isCorrect: false, near: 5 },
    { answer: 5, expected: null, isCorrect: false, near: 2 },
    { answer: 2, expected: null, isCorrect: true, near: 1 },
  ])(
    "marks only a miss, where the drawn curve reaches $answer nearest $near (right: $isCorrect)",
    ({ answer, expected, isCorrect, near }) => {
      expect(practiceTarget({ answer, isCorrect, near, points })).toStrictEqual(expected);
    },
  );
});
