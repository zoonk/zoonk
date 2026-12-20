import { describe, expect, it } from "vitest";
import { curvePointAt, outputCurve } from "./formula-model";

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

describe(curvePointAt, () => {
  const resistance = { initial: 30, max: 30, min: 6, name: "resistance" };
  const current = outputCurve({ formula: "6 / resistance", values: {}, variable: resistance });

  it("marks where the curve the learner left reaches the graded value", () => {
    const target = curvePointAt({ near: 22, points: current, y: 0.5 });

    expect(target?.y).toBe(0.5);
    expect(target?.x).toBeCloseTo(12, 1);
  });

  it("marks nothing when that curve never reaches it", () => {
    expect(curvePointAt({ near: 22, points: current, y: 2 })).toBeNull();
  });

  it("takes the place nearest the learner's when the curve reaches it twice", () => {
    const arch = outputCurve({
      formula: "x * (10 - x)",
      values: {},
      variable: { initial: 0, max: 10, min: 0, name: "x" },
    });

    expect(curvePointAt({ near: 9, points: arch, y: 9 })?.x).toBeCloseTo(9, 1);
    expect(curvePointAt({ near: 2, points: arch, y: 9 })?.x).toBeCloseTo(1, 1);
  });
});
