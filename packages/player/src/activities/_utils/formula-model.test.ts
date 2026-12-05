import { describe, expect, it } from "vitest";
import { outputCurve } from "./formula-model";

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
