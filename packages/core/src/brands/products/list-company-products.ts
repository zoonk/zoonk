import "server-only";
import { db } from "@zoonk/db";
import { productWordsIn } from "../directory/_utils/offered-language";
import { PRODUCT_ORDER } from "./product-order";

/**
 * Everything a company offers, in its page's order, each with the line its page says in this
 * language, or null.
 */
export async function listCompanyProducts({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  const products = await db.query.products.findMany({
    columns: { description: true, id: true, imageUrl: true, name: true, slug: true },
    orderBy: PRODUCT_ORDER,
    where: { archivedAt: { isNull: true }, organizationId },
    with: { words: productWordsIn(language) },
  });

  return products.map(({ words: [words], ...product }) => ({
    ...product,
    line: words?.line ?? null,
  }));
}

export type CompanyProduct = Awaited<ReturnType<typeof listCompanyProducts>>[number];
