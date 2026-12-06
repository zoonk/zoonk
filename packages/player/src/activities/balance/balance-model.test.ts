import { describe, expect, it } from "vitest";
import {
  type BalanceState,
  applyMove,
  isolatedValue,
  parseBalance,
  reachedSteps,
  solveBalance,
  splitGroups,
} from "./balance-model";

const start: BalanceState = { left: { units: 1, x: 4 }, right: { units: 7, x: 2 } };

describe(parseBalance, () => {
  it("reads each linear side as unknowns and units", () => {
    expect(parseBalance({ left: "4*x + 1", right: "7" }, "x")).toStrictEqual({
      left: { units: 1, x: 4 },
      right: { units: 7, x: 0 },
    });

    expect(parseBalance({ left: "2*(x + 3)", right: "x" }, "x")?.left).toStrictEqual({
      units: 6,
      x: 2,
    });
  });

  it("rejects sides that aren't linear or don't evaluate", () => {
    expect(parseBalance({ left: "x^2", right: "4" }, "x")).toBeNull();
    expect(parseBalance({ left: "y + 1", right: "4" }, "x")).toBeNull();
  });
});

describe(solveBalance, () => {
  it("finds the unknown that keeps both pans level", () => {
    expect(solveBalance(start)).toBe(3);
    expect(solveBalance({ left: { units: 1, x: 2 }, right: { units: 1, x: 2 } })).toBeNull();
  });
});

describe(applyMove, () => {
  it("takes one unknown or unit off a pan, never below zero", () => {
    expect(applyMove(start, { kind: "takeUnit", side: "left" }).left).toStrictEqual({
      units: 0,
      x: 4,
    });

    const empty: BalanceState = { left: { units: 0, x: 0 }, right: { units: 3, x: 1 } };

    expect(applyMove(empty, { kind: "takeX", side: "left" })).toStrictEqual(empty);
  });

  it("splits both pans into equal groups", () => {
    const grouped: BalanceState = { left: { units: 0, x: 2 }, right: { units: 6, x: 0 } };

    expect(splitGroups(grouped)).toBe(2);

    expect(applyMove(grouped, { groups: 2, kind: "split" })).toStrictEqual({
      left: { units: 0, x: 1 },
      right: { units: 3, x: 0 },
    });
  });
});

describe(isolatedValue, () => {
  it("reads the answer when one unknown stands alone on either side", () => {
    expect(isolatedValue({ left: { units: 0, x: 1 }, right: { units: 3, x: 0 } })).toBe(3);
    expect(isolatedValue({ left: { units: 3, x: 0 }, right: { units: 0, x: 1 } })).toBe(3);
    expect(isolatedValue(start)).toBeNull();
  });
});

describe(reachedSteps, () => {
  const steps = [
    parseBalance({ left: "2*x + 1", right: "7" }, "x"),
    parseBalance({ left: "2*x", right: "6" }, "x"),
    parseBalance({ left: "x", right: "3" }, "x"),
  ];

  it("counts written steps reached in order, on either side", () => {
    const afterBags: BalanceState = { left: { units: 1, x: 2 }, right: { units: 7, x: 0 } };

    expect(reachedSteps({ current: afterBags, history: [start], solution: 3, steps })).toBe(1);

    const mirrored: BalanceState = { left: { units: 6, x: 0 }, right: { units: 0, x: 2 } };

    expect(reachedSteps({ current: mirrored, history: [afterBags], solution: 3, steps })).toBe(2);
  });

  it("counts every step once the answer is reached by another path", () => {
    const solved: BalanceState = { left: { units: 0, x: 1 }, right: { units: 3, x: 0 } };

    expect(reachedSteps({ current: solved, history: [], solution: 3, steps })).toBe(3);
  });
});
