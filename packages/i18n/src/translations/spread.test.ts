import { describe, expect, it } from "vitest";
import { type ReadCatalog } from "./catalogs.ts";
import { type Catalog, type PackageName, addressOf, groupsOf } from "./groups.ts";
import { fillsOf, spreadFrom } from "./spread.ts";

function catalog(
  packageName: PackageName,
  messages: (Partial<Catalog["messages"][number]> & { english: string })[],
): ReadCatalog {
  return {
    locales: ["de", "pt"],
    messages: messages.map((message, index) => ({
      comment: "",
      id: `${packageName}-${index}`,
      translations: {},
      ...message,
    })),
    name: packageName,
    packageName,
    write: async () => {},
  };
}

describe(spreadFrom, () => {
  it("copies one copy's wording to every copy that reads differently, in its own argument names", () => {
    const [group] = groupsOf([
      catalog("player", [{ english: "{count} left", translations: { pt: "Faltam {count}" } }]),
      catalog("android", [
        { english: "{arg1} left", kinds: { arg1: "s" }, translations: { pt: "Restam {arg1}" } },
        { english: "{arg1} left", kinds: { arg1: "s" }, translations: { pt: "Faltam {arg1}" } },
      ]),
      catalog("apple", [{ english: "{arg1} left" }]),
    ]);

    const from = group!.occurrences[0]!;
    const spreads = spreadFrom({ from, group: group!, locales: ["pt"] });

    expect(
      spreads.map(({ occurrence, locale, translation }) => [
        addressOf(occurrence),
        locale,
        translation,
      ]),
    ).toStrictEqual([
      ["android/android/android-0", "pt", "Faltam {arg1}"],
      ["apple/apple/apple-0", "pt", "Faltam {arg1}"],
    ]);
  });

  it("copies nothing for a locale the chosen copy hasn't translated", () => {
    const [group] = groupsOf([
      catalog("main", [{ english: "Keep going", translations: { pt: "Continue" } }]),
      catalog("learn", [{ english: "Keep going", translations: { de: "Weiter so" } }]),
    ]);

    const from = group!.occurrences[0]!;

    expect(spreadFrom({ from, group: group!, locales: ["de"] })).toStrictEqual([]);
  });

  it("leaves a web copy with tags around words to its own translation when only a native copy has one", () => {
    const [group] = groupsOf([
      catalog("learn", [{ english: "<number>+{points}</number> <words>Brain Power</words>" }]),
      catalog("android", [
        {
          english: "+{arg1} Brain Power",
          kinds: { arg1: "d" },
          translations: { pt: "+{arg1} de Poder Cerebral" },
        },
      ]),
    ]);

    expect(fillsOf(group!)).toStrictEqual([]);

    const native = group!.occurrences.find(
      (occurrence) => occurrence.catalog.packageName === "android",
    )!;

    expect(() => spreadFrom({ from: native, group: group!, locales: ["pt"] })).toThrow(/web copy/u);
  });
});
