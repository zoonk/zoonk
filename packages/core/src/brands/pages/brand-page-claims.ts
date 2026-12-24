import { toNameKey } from "../../library/products/product-keys";

const NUMBERS = /\p{Nd}+(?:[.,]\p{Nd}+)*/gu;
const MONEY_OR_SHARE = /[%\p{Sc}]/u;
const NOT_WORDS = /[^\p{L}\p{N}]+/gu;

/** Letters and digits alone, so a line break, a bullet or a curly quote never hides a real quote. */
function toMatchable(text: string): string {
  return text.normalize("NFKC").toLowerCase().replaceAll(NOT_WORDS, " ").trim();
}

/** Spaces don't count: some languages write none, and a site's own markup splits words. */
function holds(pages: string, text: string): boolean {
  const wanted = toMatchable(text).replaceAll(" ", "");
  return wanted !== "" && pages.replaceAll(" ", "").includes(wanted);
}

/** A number in a product's name or line has to be one the site writes ("RO1", "4K"). */
function inventsNumber(pages: string, text: string): boolean {
  return (text.match(NUMBERS) ?? []).some((number) => !holds(pages, number));
}

/** Whether a line about the company will stay true: no price or share, and no number the pages lack. */
export function isTrueLine({ line, pages }: { line: string; pages: string }): boolean {
  return isLasting(line) && !inventsNumber(toMatchable(pages), line);
}

/** Whether a page says these words, whatever its spacing and punctuation. */
export function holdsPassage(page: string, passage: string): boolean {
  return holds(toMatchable(page), passage);
}

/** The products whose name and quoted passage the site writes, each once, with lines that stay true. */
export function keepProductClaims<Found extends { lines: object; name: string; quote: string }>({
  pages,
  products,
}: {
  pages: string;
  products: readonly Found[];
}): Found[] {
  const source = toMatchable(pages);

  return products.filter(
    ({ lines, name, quote }, index) =>
      holds(source, quote) &&
      holds(source, name) &&
      Object.values(lines).every(
        (line) => typeof line === "string" && isLasting(line) && !inventsNumber(source, line),
      ) &&
      products.findIndex((other) => toNameKey(other.name) === toNameKey(name)) === index,
  );
}

/** Prices and shares change, and nobody would check them again. */
function isLasting(text: string): boolean {
  return !MONEY_OR_SHARE.test(text);
}
