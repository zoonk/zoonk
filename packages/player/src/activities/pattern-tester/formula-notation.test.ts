import { describe, expect, it } from "vitest";
import { formulaPlaceholder, isSpreadsheetFormula, shownFormula } from "./formula-notation";

describe(isSpreadsheetFormula, () => {
  it.each([
    [["A1", "B1"], true],
    [["aa12"], true],
    [["p"], false],
    [["A1", "rate"], false],
    [[], false],
  ])("reads %j", (names, expected) => {
    expect(isSpreadsheetFormula(names)).toBe(expected);
  });
});

describe(formulaPlaceholder, () => {
  it.each([
    [["A1", "B1"], "=A1*B1"],
    [["C2"], "=C2*2"],
    [["p"], "2p + 1"],
    [["l", "w"], "2l + w"],
    [["price"], "2 × price + 1"],
  ])("shows %j as %s", (names, expected) => {
    expect(formulaPlaceholder(names)).toBe(expected);
  });
});

describe(shownFormula, () => {
  it("starts a spreadsheet formula with = and leaves algebra as the lesson writes it", () => {
    expect(shownFormula({ names: ["A1", "B1"], solution: "A1*(1+B1)" })).toBe("=A1*(1+B1)");
    expect(shownFormula({ names: ["p"], solution: "5(p + 2)" })).toBe("5(p + 2)");
    expect(shownFormula({ names: ["A1"], solution: "=A1*0.15" })).toBe("=A1*0.15");
  });
});
