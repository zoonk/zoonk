import { describe, expect, it } from "vitest";
import { pickProducts } from "./pick-products";

const MAX_DESCRIBED_PRODUCTS = 40;
const MAX_NAMED_PRODUCTS = 400;

const KINDS = ["Lamp", "Mirror", "Curtain", "Rug", "Shelf", "Basket", "Vase", "Cushion"];
const ROOMS = ["kitchen", "hallway", "bedroom", "office", "garden", "bathroom"];

/** Hundreds of things that share their words, as a real catalog's do. */
const catalog = Array.from({ length: 600 }, (_, index) => {
  const kind = KINDS[index % KINDS.length] ?? "";
  const room = ROOMS[index % ROOMS.length] ?? "";

  return {
    description: `A ${kind.toLowerCase()} for your ${room}, made to last with the best materials.`,
    line: null,
    name: `${kind} ${index}`,
  };
});

function pick(words: string, product: { description?: string; line?: string; name: string }) {
  const last = { description: "", line: null, ...product };
  const { described, named } = pickProducts({ products: [...catalog, last], words });

  return { described: described.length, found: described.includes(last), named: named.length };
}

describe(pickProducts, () => {
  it("reads every product of a company with few, in the page's order", () => {
    const few = catalog.slice(0, MAX_DESCRIBED_PRODUCTS);

    expect(pickProducts({ products: few, words: "anything" })).toStrictEqual({
      described: few,
      named: [],
    });
  });

  it.each([
    ["a word in another form", "my chains keep slipping", { name: "Chain oil" }],
    [
      "a word inside a longer one",
      "meine Fahrradkette springt",
      { line: "Pflegt die Kette.", name: "K2" },
    ],
    [
      "a language without spaces",
      "自転車の鎖がすぐ外れます",
      { line: "鎖の伸びを測ります。", name: "C1" },
    ],
    [
      "the person's language, when only the page's line has it",
      "minha corrente está pulando",
      { description: "Chain checker.", line: "Mede o desgaste da corrente.", name: "CC-1" },
    ],
  ])("finds the last of hundreds by %s, and reads no more than fit", (_, words, product) => {
    expect(pick(words, product)).toStrictEqual({
      described: MAX_DESCRIBED_PRODUCTS,
      found: true,
      named: MAX_NAMED_PRODUCTS,
    });
  });

  it("still reads what the page puts first when no product shares a word", () => {
    const { described: picked } = pickProducts({ products: catalog, words: "zzz" });

    expect(picked.slice(0, 5)).toStrictEqual(catalog.slice(0, 5));
  });
});
