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
    prisma.orm.public.Product.where({ archivedAt: null, organizationId })
      .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
      .select("description", "id", "imageUrl", "name", "slug")
      .all(),
    prisma.orm.public.BrandPage.where({ language, organizationId }).select("productLines").first(),
  ]);

  const lines = getProductLines(page);
  const written = new Map(lines.map(({ line, productId }, place) => [productId, { line, place }]));
  const placeOf = (id: string) => written.get(id)?.place ?? lines.length;

  return products
    .map((product) => ({ ...product, line: written.get(product.id)?.line ?? null }))
    .toSorted((first, second) => placeOf(first.id) - placeOf(second.id));
}

export type CompanyProduct = Awaited<ReturnType<typeof listCompanyProducts>>[number];
