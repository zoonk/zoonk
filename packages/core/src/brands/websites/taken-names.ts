import { prisma } from "@zoonk/db";

/**
 * What the company already sells, by the names a product is matched on. One that left with its website
 * can come back, from this one or another.
 */
export async function listTakenNames(organizationId: string): Promise<Set<string>> {
  const products = await prisma.product.findMany({
    select: { aliases: true, archivedAt: true, normalizedName: true, websiteDocumentId: true },
    where: { organizationId },
  });

  return new Set(
    products.flatMap(({ aliases, archivedAt, normalizedName, websiteDocumentId }) =>
      archivedAt && websiteDocumentId ? aliases : [normalizedName, ...aliases],
    ),
  );
}
