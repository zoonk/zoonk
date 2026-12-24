import { describe, expect, it } from "vitest";
import { isTrueLine, keepProductClaims } from "./brand-page-claims";

const PAGES = `# https://emberandclay.example/
The Wren
A tabletop kiln for test tiles,
jewelry and small cups. Fires to cone 6.
$1,290 The Wren`;

const WREN = {
  lines: { en: "A small kiln for a table." },
  name: "The Wren",
  quote: "A tabletop kiln for test tiles, jewelry and small cups",
};

function keep(products: (typeof WREN)[]) {
  return keepProductClaims({ pages: PAGES, products });
}

describe(keepProductClaims, () => {
  it("keeps a product whose name and quote are on the site, once, across line breaks", () => {
    expect(keep([WREN, WREN])).toStrictEqual([WREN]);
  });

  it("drops a product the site never names or never describes that way", () => {
    expect(
      keep([
        { ...WREN, name: "The Falcon" },
        { ...WREN, quote: "The quietest kiln ever made" },
        { ...WREN, lines: { en: "Yours for $1,290." } },
      ]),
    ).toStrictEqual([]);
  });
});

describe(isTrueLine, () => {
  it.each([
    ["Fire to cone 6", true],
    ["Fire to cone 10", false],
    ["Save 20% on firing", false],
    ["Pay $1,290", false],
  ])("reads %s as %s", (line, isTrue) => {
    expect(isTrueLine({ line, pages: PAGES })).toBe(isTrue);
  });
});
