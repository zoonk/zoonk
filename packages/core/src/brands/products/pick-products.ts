import { normalizeString } from "@zoonk/utils/string";
import { type CompanyProduct } from "./list-company-products";

/** Read with the line that says what each does. */
export const MAX_DESCRIBED_PRODUCTS = 40;
/** The page's first ones always are, so a need in words no product uses still meets what sells most. */
const FIRST_PRODUCTS = 10;
/** Read by name alone, which says "Tubeless kit" to someone with a flat tire though no word matches. */
export const MAX_NAMED_PRODUCTS = 400;

const PIECE_LENGTH = 3;
/** One character carries a whole word there, so three together rarely repeat. */
const SHORT_PIECE_LENGTH = 2;
const WITHOUT_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

type ProductWords = Pick<CompanyProduct, "description" | "line" | "name">;

/**
 * Pieces of words, not whole ones, so "chains" meets "chain", "Fahrradkette" meets "Kette" and a
 * language written without spaces matches at all.
 */
function toPieces(text: string): Set<string> {
  return new Set(
    normalizeString(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .flatMap((word) => {
        const size = WITHOUT_SPACES.test(word) ? SHORT_PIECE_LENGTH : PIECE_LENGTH;
        const count = Math.max(word.length - size + 1, 1);
        return Array.from({ length: count }, (_, start) => word.slice(start, start + size));
      }),
  );
}

/**
 * How much of the person's words each product's own hold. A piece few products share counts for more,
 * so "with" and "your" say nothing.
 */
function scoreProducts({
  products,
  words,
}: {
  products: readonly ProductWords[];
  words: string;
}): number[] {
  const asked = toPieces(words);

  const shared = products.map(({ description, line, name }) =>
    [...toPieces(`${name} ${line ?? ""} ${description}`)].filter((piece) => asked.has(piece)),
  );

  const holders = new Map<string, number>();

  for (const piece of shared.flat()) {
    holders.set(piece, (holders.get(piece) ?? 0) + 1);
  }

  return shared.map((pieces) =>
    pieces.reduce(
      (total, piece) => total + Math.log(products.length / (holders.get(piece) ?? 1)),
      0,
    ),
  );
}

/**
 * The products a request is read with, each group in the page's order: all of a short list, and of a
 * long one the page's first and the closest to the person's words, then the next closest by name. So
 * a reading costs the same for a company with three hundred products or three thousand.
 */
export function pickProducts<Product extends ProductWords>({
  products,
  words,
}: {
  products: readonly Product[];
  words: string;
}): { described: Product[]; named: Product[] } {
  if (products.length <= MAX_DESCRIBED_PRODUCTS) {
    return { described: [...products], named: [] };
  }

  const scores = scoreProducts({ products, words });
  const places = [...products.keys()];

  const closest = places
    .slice(FIRST_PRODUCTS)
    .toSorted((one, other) => (scores[other] ?? 0) - (scores[one] ?? 0) || one - other);

  const free = MAX_DESCRIBED_PRODUCTS - FIRST_PRODUCTS;
  const described = new Set([...places.slice(0, FIRST_PRODUCTS), ...closest.slice(0, free)]);
  const named = new Set(closest.slice(free, free + MAX_NAMED_PRODUCTS));

  return {
    described: products.filter((_, place) => described.has(place)),
    named: products.filter((_, place) => named.has(place)),
  };
}
