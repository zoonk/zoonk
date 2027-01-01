import { describe, expect, it } from "vitest";
import { getVisitorLanguagePattern } from "./visitor-language";

/** A routing rule matches a header's whole value. */
function read(pattern: string, header: string): string | null {
  return new RegExp(`^${pattern}$`, "u").exec(header)?.groups?.lang ?? null;
}

describe(getVisitorLanguagePattern, () => {
  it.each([
    ["pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7", "pt"],
    ["nl-NL,nl;q=0.9,de;q=0.8,en;q=0.7", "de"],
    ["nl-NL, nl;q=0.9, pt-BR;q=0.8", "pt"],
    ["fil-PH,fil;q=0.9,en-US;q=0.8,es;q=0.7", "en"],
    ["en-US,en;q=0.9,pt;q=0.8", "en"],
    ["de", "de"],
    ["nl-NL,nl;q=0.9", null],
    ["*", null],
  ])("reads %s as %s", (header, language) => {
    expect(read(getVisitorLanguagePattern(), header)).toBe(language);
  });

  it("matches only a visitor whose first language of ours is among the ones asked for", () => {
    const pattern = getVisitorLanguagePattern(["pt", "de"]);

    expect(read(pattern, "nl-NL,nl;q=0.9,pt-BR;q=0.8,en;q=0.7")).toBe("pt");
    expect(read(pattern, "en-US,en;q=0.9,pt;q=0.8")).toBeNull();
  });
});
