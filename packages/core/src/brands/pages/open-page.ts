import {
  type BrandSite,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { writeProductLines } from "../products/product-lines";

/**
 * Turns what we read of a company into its page, in its main language: its line and each product's.
 * What the company wrote itself stays.
 */
export async function openPage(
  tx: TransactionClient,
  { organizationId, state }: { organizationId: string; state: BrandSite["state"] },
): Promise<void> {
  const { brandSite, description, products } = foundRow(
    await tx.query.organizations.findFirst({
      columns: { description: true },
      where: { id: organizationId },
      with: {
        brandSite: { columns: { languages: true } },
        products: { where: { archivedAt: { isNull: true } } },
      },
    }),
  );

  const language = brandSite?.languages[0] ?? "en";

  await tx
    .insert(tables.brandPages)
    .values({ language, line: description, organizationId })
    .onConflictDoUpdate({
      set: { line: sql`COALESCE(${tables.brandPages.line}, EXCLUDED.line)` },
      target: [tables.brandPages.organizationId, tables.brandPages.language],
    });

  await writeProductLines(tx, {
    language,
    lines: products.flatMap(({ description: line, id }) => (line ? [{ line, productId: id }] : [])),
  });

  foundRow(
    await tx
      .update(tables.brandSites)
      .set({ state })
      .where(eq(tables.brandSites.organizationId, organizationId))
      .returning({ id: tables.brandSites.id }),
  );
}

/** What we read of a company becomes its team's page, which only they see until they go live. */
export async function openClaimedPage(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  const waits = await tx.$count(
    tables.brandSites,
    matching.brandSites({
      claimedAt: { isNotNull: true },
      organizationId,
      removedAt: { isNull: true },
      state: "found",
    }),
  );

  if (waits > 0) {
    await openPage(tx, { organizationId, state: "draft" });
  }
}
