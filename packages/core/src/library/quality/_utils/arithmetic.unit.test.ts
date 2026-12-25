import { describe, expect, it } from "vitest";
import { findArithmeticErrors } from "./arithmetic";

function errorsIn(text: string, locale = "en"): string[] {
  return findArithmeticErrors({ locale, text });
}

describe(findArithmeticErrors, () => {
  it("accepts right arithmetic in prose, LaTeX and chains", () => {
    expect(errorsIn("Divide: 20 ÷ 80 = 0.25, so the price went up 25%.")).toStrictEqual([]);
    expect(errorsIn(String.raw`\frac{20}{80} = 0.25`)).toStrictEqual([]);
    expect(errorsIn(String.raw`$100 \times 1.1^{2} = 121$`)).toStrictEqual([]);
    expect(errorsIn("300 / 2,400 = 0.125 = 12.5%")).toStrictEqual([]);
    expect(errorsIn("2^10 = 1,024")).toStrictEqual([]);
  });

  it("allows rounding to the digits shown and approximations", () => {
    expect(errorsIn("20 / 3 = 6.67")).toStrictEqual([]);
    expect(errorsIn("1 / 3 = 0.3")).toStrictEqual([]);
    expect(errorsIn("12 / 7 ≈ 1.7")).toStrictEqual([]);
  });

  it("flags wrong results", () => {
    expect(errorsIn("So 20 ÷ 80 = 0.4 of the old price.")).toHaveLength(1);
    expect(errorsIn(String.raw`\frac{2400 - 300}{2400} = 0.8`)).toHaveLength(1);
    expect(errorsIn("50 × 2 = 100 and 100 × 0.5 = 60")).toHaveLength(1);
    expect(errorsIn("-3 + 5 = 8")).toHaveLength(1);
  });

  it("reads numbers the way the lesson's locale writes them", () => {
    expect(errorsIn("R$ 2.400 × 0,1 = 240", "pt")).toStrictEqual([]);
    expect(errorsIn("1.000 × 1,1 = 1.100", "pt")).toStrictEqual([]);
    expect(errorsIn(String.raw`$0{,}25 \times 80 = 20$`, "pt")).toStrictEqual([]);
    expect(errorsIn("1.000 × 1,1 = 1.200", "pt")).toHaveLength(1);
    expect(errorsIn("1,2 / 0,048 = 25 ve 1,2 / 0,048 + 12 = 37", "tr")).toStrictEqual([]);
    expect(errorsIn("12.500 × 2 = 25.000", "tr")).toStrictEqual([]);
    expect(errorsIn("%20 × 50 = 10", "tr")).toStrictEqual([]);
    expect(errorsIn(String.raw`$6000 \cdot 2 = 12\,000$ zł`, "pl")).toStrictEqual([]);
    expect(errorsIn("0,5 × 25 000 = 12 500", "pl")).toStrictEqual([]);
    expect(errorsIn("0.5 × 1,200 = 600", "es-MX")).toStrictEqual([]);
    expect(errorsIn("0,5 × 1.200 = 600", "es-ES")).toStrictEqual([]);
    expect(errorsIn("W roku 2025 120 + 80 = 200 osób zdało.", "pl")).toStrictEqual([]);
    expect(errorsIn("600 + 634 = 1'234", "de-CH")).toStrictEqual([]);
    expect(errorsIn("1/2 = 50 %", "fr")).toStrictEqual([]);
    expect(errorsIn("1,2 / 0,048 = 30", "tr")).toHaveLength(1);
    expect(errorsIn(String.raw`$\frac{1{,}2}{0{,}048} = 30$`, "tr")).toHaveLength(1);
    expect(errorsIn("50,000 × 2 = 1,00,005", "en-IN")).toHaveLength(1);
  });

  it("reads a chained step's next expression as no result", () => {
    expect(errorsIn("$-18-(-5) = -18+5 = -13$", "it")).toStrictEqual([]);
    expect(errorsIn("$-18-(-5) = -18+5 = -12$", "it")).toHaveLength(1);
  });

  it("skips what it can't read with certainty", () => {
    expect(errorsIn("x + 3 = 7")).toStrictEqual([]);
    expect(errorsIn("3x = 12")).toStrictEqual([]);
    expect(errorsIn("2x + 3 - 3 = 8, then x - 5 + 5 = 12")).toStrictEqual([]);
    expect(errorsIn("R$ 80 - R$ 20 = 70", "pt")).toStrictEqual([]);
    expect(errorsIn("1/4 = 25%")).toStrictEqual([]);
    expect(errorsIn("E = mc^2")).toStrictEqual([]);
    expect(errorsIn("a = 3, b = 4")).toStrictEqual([]);
    expect(errorsIn("3 + 4 = 5 + 2")).toStrictEqual([]);
  });
});
