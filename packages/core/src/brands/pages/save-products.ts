import { type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type PageToPublish } from "./generation";

/** A new page's products and its line about each, in the website's order. One we knew keeps its row. */
export async function saveProducts(
  tx: TransactionClient,
  {
    organizationId,
    products: found,
    provenance,
    site,
  }: Pick<PageToPublish, "organizationId" | "products" | "provenance" | "site">,
  { sourceId, websiteDocumentId }: { sourceId: string; websiteDocumentId: string },
): Promise<{ line: string; productId: string }[]> {
  const products = await tx.product.findMany({ where: { organizationId } });
  const byName = new Map(products.map((row) => [row.normalizedName, row.id]));
  const taken = products.map((row) => row.slug);
  const names = new Map(found.map((product) => [toNameKey(product.name), product]));
  names.delete("");

  const data = [...names.entries()]
    .filter(([key]) => !byName.has(key))
    .map(([normalizedName, { customersKnow, line, name }]) => {
      const slug = pickAvailableSlug({ base: toSlug(name) || normalizedName, taken });
      taken.push(slug);

      return {
        ...provenance,
        customersKnow: customersKnow || null,
        description: line,
        name,
        normalizedName,
        organizationId,
        slug,
        website: site.url,
        websiteDocumentId,
        websiteSourceId: sourceId,
      };
    });

  const created = await tx.product.createManyAndReturn({
    data,
    select: { id: true, normalizedName: true },
  });

  created.forEach((product) => byName.set(product.normalizedName, product.id));

  return [...names.entries()].flatMap(([key, { line }]) => {
    const productId = byName.get(key);
    return productId ? [{ line, productId }] : [];
  });
}
