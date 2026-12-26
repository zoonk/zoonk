import { describe, expect, it } from "vitest";
import { type SheetCode, decodeSheetCode, encodeSheetCode } from "./sheet-code.ts";

describe("a sheet's code", () => {
  const code: SheetCode = {
    page: 2,
    paper: "letter",
    student: 16_777_215,
    test: 2 ** 48 - 7,
    version: 3,
  };

  it("says the same after four of its bytes are damaged, and nothing after more", () => {
    const damaged = (bytes: number[]) =>
      decodeSheetCode(encodeSheetCode(code).map((cell, at) => cell !== bytes.includes(at >> 3)));

    expect(damaged([])).toStrictEqual(code);
    expect(damaged([20])).toStrictEqual(code);
    expect(damaged([0, 5, 12, 20])).toStrictEqual(code);
    expect(damaged([0, 5, 12, 16, 20])).toBeNull();
    expect(damaged([1, 2, 3, 4, 5, 6, 7, 8])).toBeNull();
  });
});
