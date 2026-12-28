import { PRODUCT_ORDER } from "../../products/product-order";
import { type BrandProductSummary } from "../contract";
import { productWordsIn } from "./offered-language";

/** The products a brand's page lists in one language, in its order. */
export const productsIn = (language: string) =>
  ({
    columns: { id: true, imageUrl: true, name: true, slug: true },
    orderBy: PRODUCT_ORDER,
    where: { archivedAt: { isNull: true } },
    with: { words: productWordsIn(language) },
  }) as const;

export function toListedProduct({
  words: [words],
  ...product
}: Omit<BrandProductSummary, "line"> & {
  words: readonly { line: string }[];
}): BrandProductSummary {
  return { ...product, line: words?.line ?? null };
}
