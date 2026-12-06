import { describe, expect, it } from "vitest";
import { matchesSearchTerms, parseSearchTerms, toTsQuery } from "./text-search-query";

describe(parseSearchTerms, () => {
  it("keeps words only, so terms can't inject query operators", () => {
    expect(parseSearchTerms(["C++ & (pointers) | !memory:*", "  ", "---"])).toStrictEqual([
      [["c"], ["pointers"], ["memory"]],
    ]);
  });
});

describe(toTsQuery, () => {
  it("requires every word of a term and accepts any term", () => {
    expect(toTsQuery(parseSearchTerms(["função afim", "reta"]))).toBe(
      "((função | funcao) & afim) | (reta)",
    );
  });

  it("returns null when no term has a word", () => {
    expect(toTsQuery(parseSearchTerms(["", "?!"]))).toBeNull();
  });
});

describe(matchesSearchTerms, () => {
  const terms = parseSearchTerms(["percent off", "desconto"]);

  it("matches when every word of one term appears, ignoring accents and case", () => {
    expect(matchesSearchTerms({ terms, text: "Calculate the PERCENT you get off a price" })).toBe(
      true,
    );

    expect(
      matchesSearchTerms({ terms: parseSearchTerms(["funcao"]), text: "Gráfico da função afim" }),
    ).toBe(true);
  });

  it("doesn't match partial terms or parts of words", () => {
    expect(matchesSearchTerms({ terms, text: "Percentages of a whole" })).toBe(false);
    expect(matchesSearchTerms({ terms, text: "Descontos progressivos" })).toBe(false);
  });
});
