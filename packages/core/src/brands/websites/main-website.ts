import { type TransactionClient, foundRow, tables } from "@zoonk/db";

/**
 * The website a page is made from, first among the company's. It's read whole once the company pays
 * for its page. The caller holds the company's products lock, so a page has one.
 */
export async function saveMainWebsite(
  tx: TransactionClient,
  { domain, organizationId }: { domain: string; organizationId: string },
): Promise<{ id: string }> {
  const stored = await tx.query.brandDocuments.findFirst({
    columns: { id: true },
    where: { isMain: true, organizationId },
  });

  return (
    stored ??
    tx
      .insert(tables.brandDocuments)
      .values({
        isMain: true,
        nextReadAt: new Date(),
        organizationId,
        origin: "site",
        state: "ready",
        title: domain,
        url: `https://${domain}`,
      })
      .returning({ id: tables.brandDocuments.id })
      .then(foundRow)
  );
}
