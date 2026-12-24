import { type BrandPageWords } from "@zoonk/ai/tasks/brands/write-brand-page";
import { toNameKey } from "../../library/products/product-keys";

const NUMBERS = /\p{Nd}+(?:[.,]\p{Nd}+)*/gu;
const MONEY_OR_SHARE = /[%\p{Sc}]/u;
const NOT_WORDS = /[^\p{L}\p{N}]+/gu;

type Product = BrandPageWords["products"][number];

export type BrandPage = Omit<BrandPageWords, "products"> & { products: Omit<Product, "quote">[] };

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

/** Whether a page says these words, whatever its spacing and punctuation. */
export function holdsPassage(page: string, passage: string): boolean {
  return holds(toMatchable(page), passage);
}

/** The products whose name and quoted passage the site writes, each once, with lines that stay true. */
export function keepProductClaims<
  Found extends Pick<Product, "name" | "quote"> & { lines: object },
>({ pages, products }: { pages: string; products: readonly Found[] }): Found[] {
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

function isOnSite(pages: string, product: Product): boolean {
  return holds(pages, product.quote) && holds(pages, product.name);
}

/** Prices and shares change, and nobody would check them again. */
function isLasting(text: string): boolean {
  return !MONEY_OR_SHARE.test(text);
}

/**
 * Keeps what the site itself says. A product needs its name and its quoted passage on the pages;
 * a line with a price, a percentage or a number the pages never write goes. What was dropped comes
 * back too, for the eval and the logs.
 */
export function keepBrandPageClaims({ pages, words }: { pages: string; words: BrandPageWords }): {
  dropped: string[];
  page: BrandPage;
} {
  const source = toMatchable(pages);

  const isTrueLine = (line: string) => isLasting(line) && !inventsNumber(source, line);
  const onSite = words.products.filter((product) => isOnSite(source, product));

  const kept = onSite.filter(
    (product, index) =>
      isTrueLine(product.line) &&
      onSite.findIndex(({ name }) => toMatchable(name) === toMatchable(product.name)) === index,
  );

  const page = {
    ...words,
    customersKnow: isTrueLine(words.customersKnow) ? words.customersKnow : "",
    example: isLasting(words.example) ? words.example : "",
    lessons: words.lessons.filter((line) => isTrueLine(line)),
    problems: words.problems.filter((line) => isLasting(line)),
    products: kept.map(({ customersKnow, line, name, uses }) => ({
      customersKnow: isTrueLine(customersKnow) ? customersKnow : "",
      line,
      name,
      uses: uses.filter((use) => isTrueLine(use)),
    })),
  };

  return {
    dropped: [
      ...words.products
        .filter((product) => !kept.includes(product))
        .map((product) => `${product.name}: ${product.line}`),
      ...words.lessons.filter((line) => !page.lessons.includes(line)),
      ...words.problems.filter((line) => !page.problems.includes(line)),
    ],
    page,
  };
}
