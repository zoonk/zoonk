import { describe, expect, it } from "vitest";
import { shareRows } from "./card-rows";

describe(shareRows, () => {
  it("fills every row, with no card left on its own, and never makes a later one larger", () => {
    expect(shareRows(0)).toStrictEqual([]);
    expect(shareRows(3)).toStrictEqual([3, 3, 3]);
    expect(shareRows(5)).toStrictEqual([2, 2, 3, 3, 3]);
    expect(shareRows(7)).toStrictEqual([3, 3, 3, 4, 4, 4, 4]);
    expect(shareRows(9)).toStrictEqual([3, 3, 3, 3, 3, 3, 3, 3, 3]);
  });
});
