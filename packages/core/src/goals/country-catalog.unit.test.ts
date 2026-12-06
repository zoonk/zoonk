import { describe, expect, it } from "vitest";
import { getCountrySuggestions } from "./_utils/country-suggestions";
import { readExamCountries } from "./_utils/goal-content-country";

function recent(code: string, id: string) {
  return {
    contentCountry: code,
    details: {},
    examBlueprint: null,
    id,
    kind: "learn" as const,
    language: "pt",
  };
}

describe("country choices", () => {
  it("leads with three earlier countries, home, then the language's countries without duplicates", () => {
    const suggested = getCountrySuggestions({
      goalId: "current",
      homeCountry: "PT",
      language: "pt",
      recent: [
        recent("DE", "current"),
        recent("FR", "one"),
        recent("FR", "two"),
        recent("DE", "three"),
        recent("US", "four"),
        recent("GB", "five"),
      ],
    });

    expect(suggested.slice(0, 5)).toStrictEqual([
      { code: "FR", lessonVariety: null, name: "França", tag: null },
      { code: "DE", lessonVariety: null, name: "Alemanha", tag: null },
      { code: "US", lessonVariety: null, name: "Estados Unidos", tag: null },
      {
        code: "PT",
        lessonVariety: { language: "pt", region: "BR" },
        name: "Portugal",
        tag: "home",
      },
      { code: "BR", lessonVariety: null, name: "Brasil", tag: null },
    ]);

    expect(suggested.length).toBeLessThanOrEqual(8);
  });

  it("leads an exam's question with the countries its name belongs to, before the app's language", () => {
    const suggested = getCountrySuggestions({
      examCountries: readExamCountries({ examCountries: ["PL", "AT", "XX", 7] }),
      homeCountry: "US",
      language: "en",
      recent: [recent("GB", "earlier")],
    });

    expect(suggested.map((choice) => choice.code).slice(0, 4)).toStrictEqual([
      "PL",
      "AT",
      "GB",
      "US",
    ]);

    expect(suggested.length).toBeLessThanOrEqual(8);
  });
});
