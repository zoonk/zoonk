import { type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type Save } from "./generation";

export async function saveProducts(tx: TransactionClient, input: Save, sourceId: string) {
  const { organizationId, site, provenance, page, translation } = input;
  const products = await tx.orm.public.Product.where({ organizationId }).all();
  const byName = new Map(products.map((row) => [row.normalizedName, row.id]));
  const taken = products.map((row) => row.slug);
  const names = new Map(page.products.map((product) => [toNameKey(product.name), product]));
  names.delete("");

  if (!translation) {
    const missing = [...names.entries()].filter(([key]) => !byName.has(key));

    const data = missing.map(([normalizedName, { customersKnow, name, line }]) => {
      const slug = pickAvailableSlug({ base: toSlug(name) || normalizedName, taken });
      taken.push(slug);

      return {
        ...provenance,
        customersKnow: [page.customersKnow, customersKnow].filter(Boolean).join(" ") || null,
        description: line,
        name,
        normalizedName,
        organizationId,
        slug,
        website: site.url,
        websiteSourceId: sourceId,
      };
    });

    if (data.length > 0) {
      const created = await tx.orm.public.Product.select("id", "normalizedName").createAll(data);

      for (const product of created) {
        byName.set(product.normalizedName, product.id);
      }
    }
  }

  return [...names.entries()].flatMap(([key, { line, uses }]) => {
    const productId = byName.get(key);
    return productId ? [{ line, productId, uses }] : [];
  });
}
