import { describe, expect, it } from "vitest";
import { searchByWords } from "./word-search";

const find = (search: string, names: readonly string[]) =>
  searchByWords(names, { search, toText: (name) => name });

describe(searchByWords, () => {
  it("finds a name typed without its accents, and one typed with them", () => {
    expect(find("jose", ["José Marques", "Ana Lima"])).toStrictEqual(["José Marques"]);
    expect(find("JOSÉ", ["Jose Marques"])).toStrictEqual(["Jose Marques"]);
  });

  it("matches the start of any word, in any order, and never the middle of one", () => {
    expect(find("mar jo", ["José Marques"])).toStrictEqual(["José Marques"]);
    expect(find("ques", ["José Marques"])).toStrictEqual([]);
    expect(find("first aid", ["First-aid at work"])).toStrictEqual(["First-aid at work"]);
  });

  it("puts names that start with it first and keeps the order of the rest", () => {
    expect(find("re", ["Late refunds", "Refunds", "Returns", "Safe recipes"])).toStrictEqual([
      "Refunds",
      "Returns",
      "Late refunds",
      "Safe recipes",
    ]);
  });

  it("finds a word inside a title written without spaces", () => {
    expect(find("対応", ["返金の対応"])).toStrictEqual(["返金の対応"]);
  });

  it("keeps everything when only signs were typed", () => {
    expect(find(" - ", ["Refunds"])).toStrictEqual(["Refunds"]);
  });
});
