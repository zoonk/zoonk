import { type TransactionClient, matching, sql, tables } from "@zoonk/db";
import { placeProducts } from "../products/product-order";
import { type FoundProduct } from "./findings";

type FoundWithId = FoundProduct & { id: string };

/** Each line the website gave, one row a language, as rows a statement can join. */
function toRows(products: readonly FoundWithId[]) {
  const rows = products.flatMap(({ id, lines }) =>
    Object.entries(lines).map(([language, line]) => ({ id, language, line })),
  );

  return sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS found (id uuid, language text, line text)`;
}

/** A line the company wrote itself stays, out of sight, for when its product comes back. */
export async function dropFoundLines(
  tx: TransactionClient,
  { products }: { products: readonly FoundWithId[] },
): Promise<void> {
  await tx.execute(sql`
    DELETE FROM product_words words USING ${toRows(products)}
    WHERE words.product_id = found.id AND words.language = found.language
      AND words.line = found.line AND words.edited_at IS NULL
  `);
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
  if (rewritten.size > 0) {
    await tx
      .delete(tables.productWords)
      .where(matching.productWords({ productId: { in: [...rewritten] } }));
  }

  await tx.execute(sql`
    INSERT INTO product_words (product_id, language, line)
    SELECT found.id, found.language, found.line FROM ${toRows(products)}
    WHERE EXISTS (
      SELECT 1 FROM brand_pages page
      WHERE page.organization_id = ${organizationId}::uuid AND page.language = found.language
    )
    ON CONFLICT DO NOTHING
  `);

  const found = new Set(products.map(({ id }) => id));

  await placeProducts(tx, {
    arrange: (all) => {
      // One that comes back keeps its place too.
      const added = all
        .filter(({ id, position }) => found.has(id) && (position === null || rewritten.has(id)))
        .map(({ id }) => id);

      const rest = all.filter(({ id }) => !added.includes(id));
      const second = rest.findIndex(({ archivedAt }) => archivedAt === null) + 1;
      return rest.map(({ id }) => id).toSpliced(second, 0, ...added);
    },
    organizationId,
  });
}
