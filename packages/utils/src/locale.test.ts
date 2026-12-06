import { describe, expect, it } from "vitest";
import { getContentLocale, getSupportedLocaleFromLanguage } from "./locale";

describe(getContentLocale, () => {
  it.each([
    ["en", "en"],
    ["es-419", "es"],
    ["pt-BR", "pt"],
    ["PT-pt", "pt"],
    ["fr-Latn-CA", "fr"],
  ])("matches the supported route locale for %s", (language, locale) => {
    expect(getContentLocale(language)).toBe(locale);
  });

  it.each(["ar", "en_US", "und"])(
    "does not invent an English content locale for %s",
    (language) => {
      expect(getContentLocale(language)).toBeNull();
    },
  );
});

describe(getSupportedLocaleFromLanguage, () => {
  it("uses the base language from regional language tags", () => {
    expect(getSupportedLocaleFromLanguage("pt-BR")).toBe("pt");
  });

  it("falls back to English for unsupported languages", () => {
    expect(getSupportedLocaleFromLanguage("ru")).toBe("en");
  });
});
