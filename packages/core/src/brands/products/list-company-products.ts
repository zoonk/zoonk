import "server-only";
import { asc, db } from "@zoonk/db";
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
    db.query.products.findMany({
      columns: { description: true, id: true, imageUrl: true, name: true, slug: true },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { archivedAt: { isNull: true }, organizationId },
    }),
    db.query.brandPages.findFirst({
      columns: { productLines: true },
      where: { language, organizationId },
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
