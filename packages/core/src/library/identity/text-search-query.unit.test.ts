import { describe, expect, it } from "vitest";
import { parseSearchTerms, toTsQuery } from "./text-search-query";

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
