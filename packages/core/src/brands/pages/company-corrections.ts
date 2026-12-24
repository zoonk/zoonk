import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type CompanyCorrections } from "./corrections-contract";

/**
 * Writes what the company's new owner fixed, in the same write that makes them its owner: until then
 * it's only a stranger's word. The caller holds `lockBrandProducts`.
 */
export async function applyCorrections(
  tx: TransactionClient,
  {
    corrections: { added, line, name, removed },
    organizationId,
  }: { corrections: CompanyCorrections; organizationId: string },
): Promise<void> {
  const company = await tx.organization.update({
    data: { description: line, name },
    include: { products: true },
    where: { id: organizationId },
  });

  // Archived, so reading the website again doesn't bring it back.
  await tx.product.updateMany({
    data: { archivedAt: new Date() },
    where: { id: { in: removed }, organizationId },
  });

  const names = new Map(added.map((product) => [toNameKey(product), product]));
  names.delete("");

  const known = company.products.filter((product) => names.has(product.normalizedName));

  await tx.product.updateMany({
    data: { archivedAt: null },
    where: { id: { in: known.map((product) => product.id) } },
  });

  for (const product of known) {
    names.delete(product.normalizedName);
  }

  const taken = company.products.map((product) => product.slug);

  await tx.product.createMany({
    data: [...names].map(([normalizedName, product]) => {
      const slug = pickAvailableSlug({ base: toSlug(product) || normalizedName, taken });
      taken.push(slug);

      return {
        description: "",
        generatedAt: new Date(),
        model: "company",
        name: product,
        normalizedName,
        organizationId,
        promptVersion: "corrections",
        runId: "corrections",
        slug,
        website: company.website ?? `https://${company.domain}/`,
      };
    }),
  });
}
