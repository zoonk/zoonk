import { type BrandPage } from "@zoonk/db";
import { z } from "zod";

const productLinesSchema = z.array(z.object({ line: z.string(), productId: z.string() }));

/** A page's own words about each product, in the page's order. */
export function getProductLines(page: Pick<BrandPage, "productLines"> | null | undefined) {
  return productLinesSchema.safeParse(page?.productLines).data ?? [];
}

/**
 * What the company offers in one sentence. A page without its own yet says it of its main product. A
 * product that left the page keeps its line there, so only one of `products` counts.
 */
export function getPageLine(
  page: Pick<BrandPage, "line" | "productLines"> | undefined,
  products: readonly { id: string }[],
): string | null {
  const main = getProductLines(page).find(({ productId }) =>
    products.some((product) => product.id === productId),
  );

  return page?.line ?? main?.line ?? null;
}
