import { describe, expect, it } from "vitest";
import { getIpCountry, getLocaleFromRequest, getRequestCountry } from "./locale-request";

function countryFromLanguage(acceptLanguage: string | null): string {
  return getRequestCountry(
    new Headers(acceptLanguage === null ? {} : { "accept-language": acceptLanguage }),
  );
}

describe(getIpCountry, () => {
  it("reads Vercel's IP country", () => {
    expect(getIpCountry(new Headers({ "x-vercel-ip-country": "BR" }))).toBe("BR");
  });

  it("never guesses a country from the browser's language", () => {
    expect(getIpCountry(new Headers({ "accept-language": "pt-BR" }))).toBeNull();
  });
});

describe(getRequestCountry, () => {
  it("takes Vercel's IP country before the browser's language", () => {
    expect(
      getRequestCountry(new Headers({ "accept-language": "pt-BR", "x-vercel-ip-country": "DE" })),
    ).toBe("DE");
  });

  it("extracts country from first tag with region", () => {
    expect(countryFromLanguage("pt-BR,pt;q=0.9")).toBe("BR");
  });

  it("skips tags without region and returns first match", () => {
    expect(countryFromLanguage("pt;q=0.9,en-US;q=0.8")).toBe("US");
  });

  it("returns US for null", () => {
    expect(countryFromLanguage(null)).toBe("US");
  });

  it("handles lowercase region subtags", () => {
    expect(countryFromLanguage("pt-br")).toBe("BR");
  });

  it("extracts region from tags with script subtags", () => {
    expect(countryFromLanguage("zh-Hant-TW")).toBe("TW");
  });
});

describe(getLocaleFromRequest, () => {
  it("uses a valid manual locale cookie before browser detection", () => {
    expect(
      getLocaleFromRequest({ acceptLanguage: "fr-FR,fr;q=0.9,en;q=0.8", cookieLocale: "de" }),
    ).toBe("de");
  });

  it("ignores invalid manual locale cookies and detects from the browser", () => {
    expect(
      getLocaleFromRequest({
        acceptLanguage: "fr-FR,fr;q=0.9,en;q=0.8",
        cookieLocale: "NEXT_LOCALE",
      }),
    ).toBe("fr");
  });

  it("reads a browser's language when its header also accepts any other", () => {
    expect(getLocaleFromRequest({ acceptLanguage: "pt-BR, *;q=0.1" })).toBe("pt");
  });
});
