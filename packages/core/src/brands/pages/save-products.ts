import { type Product, type TransactionClient, tables } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type ProductLine } from "../products/product-lines";
import { type FoundProducts, type PageRun } from "./generation";
import { type BrandSite } from "./read-brand-site";

/** One the company renamed is still found by the name its website uses. */
export function toIdsByName(
  products: readonly Pick<Product, "aliases" | "id" | "normalizedName">[],
): Map<string, string> {
  return new Map([
    ...products.flatMap(({ aliases, id }) => aliases.map((alias) => [alias, id] as const)),
    ...products.map(({ id, normalizedName }) => [normalizedName, id] as const),
  ]);
}

/** A new page's products and its line about each, in the website's order. One we knew keeps its row. */
export async function saveProducts(
  tx: TransactionClient,
  {
    organizationId,
    products: found,
    provenance,
    site,
  }: FoundProducts & Pick<PageRun, "organizationId"> & { site: Pick<BrandSite, "url"> },
  { sourceId, websiteDocumentId }: { sourceId: string; websiteDocumentId: string },
): Promise<ProductLine[]> {
  const products = await tx.query.products.findMany({ where: { organizationId } });
  const byName = toIdsByName(products);
  const taken = products.map((row) => row.slug);
  const names = new Map(found.map((product) => [toNameKey(product.name), product]));
  names.delete("");

  const added = [...names.entries()]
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

  if (added.length > 0) {
    const created = await tx
      .insert(tables.products)
      .values(added)
      .returning({ id: tables.products.id, normalizedName: tables.products.normalizedName });

    created.forEach((product) => byName.set(product.normalizedName, product.id));
  }

  return [...names.entries()].flatMap(([key, { line }]) => {
    const productId = byName.get(key);
    return productId ? [{ line, productId }] : [];
  });
}
