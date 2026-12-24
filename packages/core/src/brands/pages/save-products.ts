import { type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type Save } from "./generation";

type ProductsToSave = Pick<Save, "organizationId" | "provenance" | "translation"> & {
  page: Pick<Save["page"], "customersKnow" | "products">;
  site: Pick<Save["site"], "url">;
};

export async function saveProducts(
  tx: TransactionClient,
  input: ProductsToSave,
  { sourceId, websiteDocumentId }: { sourceId: string; websiteDocumentId: string },
) {
  const { organizationId, site, provenance, page, translation } = input;
  const products = await tx.product.findMany({ where: { organizationId } });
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
        websiteDocumentId,
        websiteSourceId: sourceId,
      };
    });

    if (data.length > 0) {
      const created = await tx.product.createManyAndReturn({
        data,
        select: { id: true, normalizedName: true },
      });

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
