import { describe, expect, it } from "vitest";
import { formatMathAnswer, formatMoney, moneySignGap, splitMoneyUnit } from "./math-answer";

const NBSP = " ";

describe(formatMathAnswer, () => {
  it("writes money in the language's currency format and other units after the number", () => {
    expect(formatMathAnswer({ language: "pt", unit: "R$", value: 1234.5 })).toBe(
      `R$${NBSP}1.234,50`,
    );

    expect(formatMathAnswer({ language: "en", unit: "$", value: 45 })).toBe("$45");
    expect(formatMathAnswer({ language: "de", unit: "€", value: 3.5 })).toBe(`3,50${NBSP}€`);
    expect(formatMathAnswer({ language: "en", unit: "km", value: 3 })).toBe(`3${NBSP}km`);
    expect(formatMathAnswer({ language: "de", unit: "%", value: 12.5 })).toBe("12,5%");
    expect(formatMathAnswer({ language: "en", unit: null, value: 7 })).toBe("7");
  });

  it.each([
    ["pl", "zł", 12.5, `12,50${NBSP}zł`],
    ["tr", "₺", 5000, "₺5.000"],
    ["ko", "₩", 5000, "₩5,000"],
    ["en", "₺", 5000, "₺5,000"],
    ["en", "zł", 12.5, `zł${NBSP}12.50`],
    ["es", "$", 12.5, "$12.50"],
    ["fr", "¥", 500, `500${NBSP}¥`],
    ["pt", "US$", 5, `US$${NBSP}5`],
    ["en", "₺ per kilo", 5000, "₺5,000 per kilo"],
    ["en", "PLN", 12.5, `PLN${NBSP}12.50`],
  ])("in %s, keeps the sign the question writes: %s", (language, unit, value, text) => {
    expect(formatMathAnswer({ language, unit, value })).toBe(text);
  });

  it("keeps fine answers and sub-cent amounts distinct", () => {
    expect(formatMathAnswer({ language: "pt", unit: "R$", value: -0.00125 })).toBe(
      `−R$${NBSP}0,00125`,
    );

    expect(formatMathAnswer({ language: "en", unit: null, value: 40 / 3 })).toBe("13.33");

    expect(formatMathAnswer({ language: "en", unit: "m", value: 0.0001234 })).toBe(
      `0.0001234${NBSP}m`,
    );
  });

  it("writes an answer of zero without a minus sign", () => {
    expect(formatMathAnswer({ language: "en", unit: null, value: -0 })).toBe("0");
    expect(formatMathAnswer({ language: "en", unit: "m", value: -0 })).toBe(`0${NBSP}m`);
  });
});

describe(moneySignGap, () => {
  it("spaces a money sign from its amount the way formatMoney does", () => {
    expect(moneySignGap({ language: "en", sign: "R$" })).toBe("");
    expect(moneySignGap({ language: "pt", sign: "R$" })).toBe(NBSP);
    expect(moneySignGap({ language: "pt", sign: "US$" })).toBe(NBSP);
    expect(moneySignGap({ language: "tr", sign: "₺" })).toBe("");
    expect(moneySignGap({ language: "es", sign: "$" })).toBe("");

    expect(`R$${moneySignGap({ language: "en", sign: "R$" })}80`).toBe(
      formatMoney({ currency: "BRL", locale: "en", value: 80 }),
    );

    expect(`R$${moneySignGap({ language: "pt", sign: "R$" })}80`).toBe(
      formatMoney({ currency: "BRL", locale: "pt", value: 80 }),
    );
  });

  it("knows no gap for a language that writes money after the amount, or a sign that isn't money", () => {
    expect(moneySignGap({ language: "de", sign: "€" })).toBeNull();
    expect(moneySignGap({ language: "pl", sign: "zł" })).toBeNull();
    expect(moneySignGap({ language: "en", sign: "₿" })).toBeNull();
  });
});

describe(splitMoneyUnit, () => {
  it("reads currency symbols and codes, and nothing else", () => {
    expect(splitMoneyUnit("$")).toStrictEqual({ currency: "$", rest: "" });
    expect(splitMoneyUnit("R$")).toStrictEqual({ currency: "R$", rest: "" });
    expect(splitMoneyUnit("EUR")).toStrictEqual({ currency: "EUR", rest: "" });
    expect(splitMoneyUnit("months")).toBeNull();
    expect(splitMoneyUnit("%")).toBeNull();
    expect(splitMoneyUnit()).toBeNull();
  });

  it("keeps the words after a currency apart from it", () => {
    expect(splitMoneyUnit("R$ per month")).toStrictEqual({ currency: "R$", rest: "per month" });
    expect(splitMoneyUnit("hours per 1,000 letters")).toBeNull();
  });
});

describe(formatMoney, () => {
  it("shows cents only when a small amount has them", () => {
    expect(formatMoney({ currency: "USD", locale: "en", value: 3.5 })).toBe("$3.50");
    expect(formatMoney({ currency: "USD", locale: "en", value: 200 })).toBe("$200");
  });

  it("keeps exact digits when asked, with a real minus sign", () => {
    expect(
      formatMoney({ currency: "USD", locale: "en", maximumFractionDigits: 2, value: 3869.684 }),
    ).toBe("$3,869.68");

    expect(formatMoney({ currency: "USD", locale: "en", signed: true, value: -500 })).toBe("−$500");

    expect(formatMoney({ currency: "USD", locale: "en", signed: true, value: 500 })).toBe("+$500");
  });

  it("writes an amount that reads as zero without a minus sign", () => {
    expect(formatMoney({ currency: "USD", locale: "en", value: -0 })).toBe("$0");
    expect(formatMoney({ currency: "USD", locale: "en", value: -0.001 })).toBe("$0");
    expect(formatMoney({ compact: true, currency: "USD", locale: "en", value: -0 })).toBe("$0");
  });
});
