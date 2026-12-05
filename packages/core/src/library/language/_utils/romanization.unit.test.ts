import { describe, expect, it } from "vitest";
import { isRomanizationOf } from "./romanization";

describe(isRomanizationOf, () => {
  it("keeps a romanization only for text in another script", () => {
    expect(isRomanizationOf({ romanization: "čaj", text: "чај" })).toBe(true);
    expect(isRomanizationOf({ romanization: "čaj", text: "čaj" })).toBe(false);
    expect(isRomanizationOf({ romanization: "T shatsu", text: "Tシャツ" })).toBe(true);
  });

  it("refuses a romanization that isn't Latin letters", () => {
    expect(isRomanizationOf({ romanization: "茶", text: "茶" })).toBe(false);
    expect(isRomanizationOf({ romanization: "!!!", text: "茶" })).toBe(false);
  });
});
