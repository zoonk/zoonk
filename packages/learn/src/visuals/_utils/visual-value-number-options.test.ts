import { formatLocalizedNumber } from "@zoonk/utils/localized-number";
import { formatMoney } from "@zoonk/utils/math-answer";
import { describe, expect, it } from "vitest";
import { visualValueNumberOptions } from "./visual-value-number-options";

function money(value: number) {
  return formatMoney({ currency: "USD", locale: "en", value, ...visualValueNumberOptions(value) });
}

describe("visual value labels", () => {
  it.each([
    [85.79, "85.79"],
    [12.5, "12.5"],
    [85, "85"],
    [1200, "1,200"],
    [0.001, "0.001"],
    [0.002, "0.002"],
    [0.0015, "0.0015"],
  ])("formats %s as %s", (value, expected) => {
    expect(formatLocalizedNumber({ locale: "en", value, ...visualValueNumberOptions(value) })).toBe(
      expected,
    );
  });

  it("formats currency with the same precision and no padding", () => {
    expect(money(0.0015)).toBe("$0.0015");
    expect(money(12.5)).toBe("$12.5");
  });
});
