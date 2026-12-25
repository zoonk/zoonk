import { describe, expect, it } from "vitest";
import { countryToCurrency, formatPrice } from "./currency";

describe(countryToCurrency, () => {
  it("handles lowercase country codes", () => {
    expect(countryToCurrency("us")).toBe("usd");
    expect(countryToCurrency("br")).toBe("brl");
  });

  it("falls back to usd for unsupported and unknown countries", () => {
    expect(countryToCurrency("AR")).toBe("usd");
    expect(countryToCurrency("XX")).toBe("usd");
    expect(countryToCurrency("ZZ")).toBe("usd");
    expect(countryToCurrency("")).toBe("usd");
  });
});

describe(formatPrice, () => {
  it("formats USD prices correctly", () => {
    expect(formatPrice(999, "usd")).toBe("$9.99");
    expect(formatPrice(1000, "usd")).toBe("$10");
    expect(formatPrice(1050, "usd")).toBe("$10.50");
    expect(formatPrice(2499, "usd")).toBe("$24.99");
  });

  it("formats zero-decimal currencies (JPY)", () => {
    expect(formatPrice(1000, "jpy")).toBe("\u00A51,000");
    expect(formatPrice(500, "jpy", "ja-JP")).toBe("\uFFE5500");
  });

  it.each([
    ["en", "try", "\u20BA1,069"],
    ["en", "sgd", "SGD\u00A01,069"],
    ["en", "nzd", "NZ$1,069"],
    ["en", "mxn", "MX$1,069"],
    ["en", "sek", "SEK\u00A01,069"],
    ["pt", "usd", "US$\u00A01.069"],
  ])(
    "in %s, writes %s so no other billing currency reads the same",
    (locale, currency, expected) => {
      expect(formatPrice(106_900, currency, locale)).toBe(expected);
    },
  );
});
