import { type BrandPage } from "@zoonk/db";
import { z } from "zod";

const productLinesSchema = z.array(z.object({ line: z.string(), productId: z.string() }));

/** A page's own words about each product, in the page's order. */
export function getProductLines(page: Pick<BrandPage, "productLines"> | null | undefined) {
  return productLinesSchema.safeParse(page?.productLines).data ?? [];
}

/** What the company offers in one sentence. A page without one yet says it of its main product. */
export function getPageLine(
  page: Pick<BrandPage, "line" | "productLines"> | undefined,
): string | null {
  return page?.line ?? getProductLines(page)[0]?.line ?? null;
}
