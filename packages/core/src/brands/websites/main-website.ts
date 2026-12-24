import { type TransactionClient } from "@zoonk/db";

/**
 * The website a page is made from, first among the company's. It's read whole once the company pays
 * for its page. The caller holds the company's products lock, so a page has one.
 */
export async function saveMainWebsite(
  tx: TransactionClient,
  { domain, organizationId }: { domain: string; organizationId: string },
): Promise<{ id: string }> {
  const stored = await tx.brandDocument.findFirst({
    select: { id: true },
    where: { isMain: true, organizationId },
  });

  return (
    stored ??
    tx.brandDocument.create({
      data: {
        isMain: true,
        nextReadAt: new Date(),
        organizationId,
        origin: "site",
        state: "ready",
        title: domain,
        url: `https://${domain}`,
      },
      select: { id: true },
    })
  );
}
