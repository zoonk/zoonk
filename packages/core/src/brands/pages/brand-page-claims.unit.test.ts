import { describe, expect, it } from "vitest";
import { keepBrandPageClaims } from "./brand-page-claims";

const PAGES = `# https://emberandclay.example/
The Wren
A tabletop kiln for test tiles,
jewelry and small cups. Fires to cone 6.
$1,290 The Wren`;

const WREN = {
  customersKnow: "",
  line: "A small kiln for a table.",
  name: "The Wren",
  quote: "A tabletop kiln for test tiles, jewelry and small cups",
  uses: ["Fire test tiles", "Make small cups"],
};

function keep(words: Partial<Parameters<typeof keepBrandPageClaims>[0]["words"]>) {
  return keepBrandPageClaims({
    pages: PAGES,
    words: {
      customersKnow: "",
      example: "",
      lessons: [],
      name: "Ember",
      problems: [],
      products: [],
      question: "?",
      ...words,
    },
  });
}

describe(keepBrandPageClaims, () => {
  it("keeps a product whose name and quote are on the site, across line breaks", () => {
    expect(keep({ products: [WREN] }).page.products).toStrictEqual([
      { customersKnow: "", line: WREN.line, name: WREN.name, uses: WREN.uses },
    ]);
  });

  it("drops a product the site never names or never describes that way", () => {
    const products = [
      { ...WREN, name: "The Falcon" },
      { ...WREN, quote: "The quietest kiln ever made" },
    ];

    expect(keep({ products })).toMatchObject({
      dropped: ["The Falcon: A small kiln for a table.", "The Wren: A small kiln for a table."],
      page: { products: [] },
    });
  });

  it("drops a price, a share and a number the site doesn't write", () => {
    const products = [{ ...WREN, uses: ["Fire to cone 6", "Fire to cone 10", "Pay $1,290"] }];
    const { page } = keep({ lessons: ["Save 20% on firing", "Load a shelf"], products });

    expect(page.products[0]?.uses).toStrictEqual(["Fire to cone 6"]);
    expect(page.lessons).toStrictEqual(["Load a shelf"]);
  });

  it("leaves the box without an example rather than showing a price", () => {
    expect(keep({ example: "buy a kiln under $900" }).page.example).toBe("");
    expect(keep({ example: "glaze a bowl evenly" }).page.example).toBe("glaze a bowl evenly");
  });

  it("lists a product once", () => {
    expect(keep({ products: [WREN, WREN] }).page.products).toHaveLength(1);
  });
});
