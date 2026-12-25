import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { toNameKey } from "../../library/products/product-keys";
import { type CompanyCorrections } from "./corrections-contract";

/** Their own words about the company stay on its academy: what we write later never replaces them. */
async function keepLine(
  tx: TransactionClient,
  { line, organizationId }: { line: string; organizationId: string },
): Promise<void> {
  const { languages } = foundRow(
    await tx.query.brandSites.findFirst({ where: { organizationId } }),
  );

  const key = { language: languages[0] ?? "en", organizationId };
  const own = { editedAt: new Date(), line };

  await tx
    .insert(tables.brandPages)
    .values({ ...key, ...own, example: "" })
    .onConflictDoUpdate({
      set: own,
      target: [tables.brandPages.organizationId, tables.brandPages.language],
    });
}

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
  if (line !== undefined || name !== undefined) {
    await tx
      .update(tables.organizations)
      .set({ description: line, name })
      .where(eq(tables.organizations.id, organizationId));
  }

  const company = foundRow(
    await tx.query.organizations.findFirst({
      where: { id: organizationId },
      with: { products: true },
    }),
  );

  if (line) {
    await keepLine(tx, { line, organizationId });
  }

  // Archived, so reading the website again doesn't bring it back.
  await tx
    .update(tables.products)
    .set({ archivedAt: new Date() })
    .where(matching.products({ id: { in: [...removed] }, organizationId }));

  const names = new Map(added.map((product) => [toNameKey(product), product]));
  names.delete("");

  const known = company.products.filter((product) => names.has(product.normalizedName));

  await tx
    .update(tables.products)
    .set({ archivedAt: null })
    .where(matching.products({ id: { in: known.map((product) => product.id) } }));

  for (const product of known) {
    names.delete(product.normalizedName);
  }

  const taken = company.products.map((product) => product.slug);

  const rows = [...names].map(([normalizedName, product]) => {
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
  });

  if (rows.length > 0) {
    await tx.insert(tables.products).values(rows);
  }
}
