import "server-only";
import { prisma } from "@zoonk/db";
import { getProductLines } from "../directory/_utils/page-line";

/**
 * Everything a company offers, in its page's order and then the oldest first, each with the line its
 * page says in this language, or null.
 */
export async function listCompanyProducts({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  const [products, page] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { description: true, id: true, imageUrl: true, name: true, slug: true },
      where: { archivedAt: null, organizationId },
    }),
    prisma.brandPage.findUnique({
      select: { productLines: true },
      where: { organizationLanguage: { language, organizationId } },
    }),
  ]);

  const lines = getProductLines(page);
  const written = new Map(lines.map(({ line, productId }, place) => [productId, { line, place }]));
  const placeOf = (id: string) => written.get(id)?.place ?? lines.length;

  return products
    .map((product) => ({ ...product, line: written.get(product.id)?.line ?? null }))
    .toSorted((first, second) => placeOf(first.id) - placeOf(second.id));
}

export type CompanyProduct = Awaited<ReturnType<typeof listCompanyProducts>>[number];
