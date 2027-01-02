import { describe, expect, it } from "vitest";
import { byName } from "./by-name";

describe("the order teams are listed in", () => {
  it("counts, and doesn't mind capitals or accents", () => {
    const names = ["Shop 10", "warehouse", "Shop 2", "Água", "Shop 1", "Support"];

    expect(names.map((name) => ({ name })).toSorted(byName)).toStrictEqual(
      ["Água", "Shop 1", "Shop 2", "Shop 10", "Support", "warehouse"].map((name) => ({ name })),
    );
  });
});
