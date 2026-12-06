import { describe, expect, it } from "vitest";
import { type GridFields, cellOptions, fillShare, sameCell } from "./grid-model";

const punnett: GridFields = {
  columns: { label: "White parent", values: ["p", "p"] },
  rows: { label: "Purple parent", values: ["P", "p"] },
  rule: "alleles",
  title: "Flower color",
  traits: { dominant: "Purple", recessive: "White" },
};

const dice: GridFields = {
  columns: { label: "Second die", values: [1, 2] },
  rows: { label: "First die", values: [1, 2] },
  rule: "sum",
  title: "Two dice",
};

describe(cellOptions, () => {
  it("offers the three genotypes of one gene, dominant first, whatever letter it uses", () => {
    expect(cellOptions(punnett, [])).toStrictEqual(["PP", "Pp", "pp"]);

    const round = { ...punnett, rows: { label: "Round parent", values: ["r", "R"] } };

    expect(cellOptions(round, [])).toStrictEqual(["RR", "Rr", "rr"]);
  });

  it("offers every value the numbers combine to once, smallest first", () => {
    expect(cellOptions(dice, ["2", "3", "3", "4"])).toStrictEqual(["2", "3", "4"]);
    expect(cellOptions(dice, ["12", "4", "9"])).toStrictEqual(["4", "9", "12"]);
  });
});

describe(sameCell, () => {
  it("reads a genotype in either order, and a number as written", () => {
    expect(sameCell("pP", "Pp")).toBe(true);
    expect(sameCell("PP", "Pp")).toBe(false);
    expect(sameCell("7", " 7 ")).toBe(true);
    expect(sameCell("7", "8")).toBe(false);
  });
});

describe(fillShare, () => {
  it("counts the cells a check reads once the grid is full, as core does", () => {
    const fill = ["Pp", "Pp", "pp", "pp"];

    expect(fillShare(fill, "recessive")).toBe(0.5);
    expect(fillShare(fill, "dominant")).toBe(0.5);
    expect(fillShare(fill, "pP")).toBe(0.5);
    expect(fillShare(["2", "3", "3", "4"], "3")).toBe(0.5);
    expect(fillShare(["Pp", null, "pp", "pp"], "recessive")).toBeNull();
  });
});
