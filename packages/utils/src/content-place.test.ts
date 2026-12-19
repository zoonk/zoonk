import { describe, expect, it } from "vitest";
import { getContentFormattingLocale, resolveContentCountry } from "./content-place";

describe(resolveContentCountry, () => {
  it("sets content in the language's own country unless it names another", () => {
    expect(resolveContentCountry({ country: null, language: "pt" })).toBe("BR");
    expect(resolveContentCountry({ country: "PT", language: "pt" })).toBe("PT");
    expect(resolveContentCountry({ country: "ZZ", language: "es" })).toBe("MX");
  });

  it("sets a language course where its language is spoken, whatever its readers' language", () => {
    expect(resolveContentCountry({ country: null, language: "en", targetLanguage: "pl" })).toBe(
      "PL",
    );

    expect(resolveContentCountry({ country: null, language: "pt", targetLanguage: "it" })).toBe(
      "IT",
    );

    expect(resolveContentCountry({ country: null, language: "en", targetLanguage: "da" })).toBe(
      "DK",
    );

    expect(
      resolveContentCountry({ country: null, language: "en", targetLanguage: "ar" }),
    ).toBeNull();
  });

  it("keeps a language exam in its own country, not the one its language's lessons teach", () => {
    const dele = { country: "ES", language: "pt", targetLanguage: "es" };

    expect(resolveContentCountry(dele)).toBe("ES");
  });
});

describe(getContentFormattingLocale, () => {
  it("formats numbers the way content set in its country writes them", () => {
    expect(getContentFormattingLocale({ country: null, language: "es" })).toBe("es-MX");
    expect(getContentFormattingLocale({ country: "ES", language: "es" })).toBe("es-ES");
    expect(getContentFormattingLocale({ country: null, language: "tr" })).toBe("tr");
    expect(getContentFormattingLocale({ country: "PT", language: "pt" })).toBe("pt-PT");
    expect(getContentFormattingLocale({ country: null, language: "cs" })).toBe("cs");
  });
});
