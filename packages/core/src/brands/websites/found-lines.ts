import { type TransactionClient } from "@zoonk/db";
import { getProductLines } from "../directory/_utils/page-line";
import { type FoundProduct } from "./findings";

type FoundWithId = FoundProduct & { id: string };

/** Two websites' products can be added at once, and each writes a page's whole list. */
async function lockPages(tx: TransactionClient, organizationId: string) {
  await tx.$queryRaw`
    SELECT id FROM brand_pages WHERE organization_id = ${organizationId}::uuid
    ORDER BY id FOR NO KEY UPDATE
  `;

  return tx.brandPage.findMany({ where: { organizationId } });
}

/** A line the company wrote itself stays, out of sight, for when its product comes back. */
export async function dropFoundLines(
  tx: TransactionClient,
  { organizationId, products }: { organizationId: string; products: readonly FoundWithId[] },
): Promise<void> {
  const pages = await lockPages(tx, organizationId);
  const found = new Map(products.map(({ id, lines }) => [id, lines]));

  await Promise.all(
    pages.map((page) =>
      tx.brandPage.update({
        data: {
          productLines: getProductLines(page).filter(
            ({ line, productId }) => found.get(productId)?.[page.language] !== line,
          ),
        },
        where: { id: page.id },
      }),
    ),
  );
}

/**
 * Second in the page's order: the first stays what the company leads with, and a visitor sees it. A
 * product that comes back keeps the line it had, which the company may have written, unless another
 * website describes it now.
 */
export async function addFoundLines(
  tx: TransactionClient,
  {
    organizationId,
    products,
    rewritten,
  }: { organizationId: string; products: readonly FoundWithId[]; rewritten: ReadonlySet<string> },
): Promise<void> {
  const pages = await lockPages(tx, organizationId);

  const shown = await tx.product.findMany({
    select: { id: true },
    where: { archivedAt: null, id: { notIn: products.map(({ id }) => id) }, organizationId },
  });

  const shownIds = new Set(shown.map(({ id }) => id));

  await Promise.all(
    pages.map((page) => {
      const lines = getProductLines(page).filter(({ productId }) => !rewritten.has(productId));
      const written = new Set(lines.map(({ productId }) => productId));
      const second = lines.findIndex(({ productId }) => shownIds.has(productId)) + 1;

      const added = products.flatMap(({ id, lines: found }) => {
        const line = found[page.language];
        return line && !written.has(id) ? [{ line, productId: id }] : [];
      });

      return tx.brandPage.update({
        data: { productLines: lines.toSpliced(second, 0, ...added) },
        where: { id: page.id },
      });
    }),
  );
}
