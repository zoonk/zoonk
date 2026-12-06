import { describe, expect, it } from "vitest";
import {
  getContentCurrency,
  getCountryChoices,
  getLanguageCountry,
  getTaughtCountry,
  isCountryCode,
} from "./countries";

const ALL_CHOICES = getCountryChoices({ userLanguage: "en" });

describe(isCountryCode, () => {
  it.each(["BR", "XK"])("accepts %s", (code) => {
    expect(isCountryCode(code)).toBe(true);
  });

  it.each(["ZZ", "UK", "br", "constructor"])("rejects %s", (code) => {
    expect(isCountryCode(code)).toBe(false);
  });
});

describe(getLanguageCountry, () => {
  it("reads a regional tag as its language, never as a country", () => {
    expect(getLanguageCountry("pt-PT")).toBe("BR");
    expect(getLanguageCountry("es-AR")).toBe("MX");
  });
});

describe(getTaughtCountry, () => {
  it.each([
    ["zh-TW", "TW"],
    ["ca", "ES"],
    ["cy", "GB"],
  ])("sets %s lessons in %s, app language or not", (language, country) => {
    expect(getTaughtCountry(language)).toBe(country);
  });

  it("has no country for a language taught for no one country", () => {
    expect(getTaughtCountry("ar")).toBeNull();
    expect(getTaughtCountry("not a tag")).toBeNull();
  });
});

describe(getContentCurrency, () => {
  it.each([
    ["PT", "EUR"],
    ["BR", "BRL"],
  ])("writes prices in %s as %s", (country, currency) => {
    expect(getContentCurrency(country)).toBe(currency);
  });

  it("has no currency for a code that isn't a country or a country without one", () => {
    expect(getContentCurrency("ZZ")).toBeNull();
    expect(getContentCurrency("AQ")).toBeNull();
  });

  it("only names currencies Intl can format", () => {
    const known = new Set(Intl.supportedValuesOf("currency"));
    const currencies = ALL_CHOICES.map(({ code }) => getContentCurrency(code)).filter(Boolean);

    expect(currencies.filter((currency) => !known.has(currency ?? ""))).toStrictEqual([]);
  });
});

describe(getCountryChoices, () => {
  it("puts the given countries first, in their order, once", () => {
    const choices = getCountryChoices({ first: ["PT", "BR", "ZZ", "PT"], userLanguage: "pt" });

    expect(choices.slice(0, 2)).toStrictEqual([
      { code: "PT", name: "Portugal" },
      { code: "BR", name: "Brasil" },
    ]);

    expect(choices).toHaveLength(250);
    expect(choices.filter(({ code }) => code === "PT")).toHaveLength(1);
  });
});
