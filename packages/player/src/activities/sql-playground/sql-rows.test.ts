import { describe, expect, it } from "vitest";
import { compareRows } from "./sql-rows";

const expected = {
  columns: ["name", "population"],
  rows: [
    ["India", 1451],
    ["China", 1419],
    ["Indonesia", 283],
  ],
};

describe(compareRows, () => {
  it("pairs each shared row once even when an extra row shifts the rest", () => {
    expect(
      compareRows({
        actual: {
          columns: ["Name", "population"],
          rows: [
            ["China", 1419],
            ["China", 1419],
            ["Brazil", 212],
            ["India", 1451],
          ],
        },
        expected,
      }),
    ).toStrictEqual({
      actualMatched: [true, false, false, true],
      expectedFound: [true, true, false],
    });
  });

  it("compares each value under its own heading when the columns come in another order", () => {
    expect(
      compareRows({
        actual: {
          columns: ["population", "name"],
          rows: [
            [1419, "China"],
            [212, "Brazil"],
          ],
        },
        expected,
      }),
    ).toStrictEqual({ actualMatched: [true, false], expectedFound: [false, true, false] });
  });

  it("makes no claims about rows when the columns differ", () => {
    expect(
      compareRows({ actual: { ...expected, columns: ["name", "area"] }, expected }),
    ).toBeNull();
  });
});
