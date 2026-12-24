import { type BrandDocument, type TransactionClient, prisma } from "@zoonk/db";
import { isSamePage } from "../../../library/products/site-addresses";

/** What the company already reads at this address for the same people, with or without `www`. */
export async function findSameAddress(
  {
    audience,
    organizationId,
    url,
  }: Pick<BrandDocument, "audience" | "organizationId"> & { url: string },
  db: TransactionClient = prisma,
): Promise<{ id: string; title: string } | null> {
  const documents = await db.brandDocument.findMany({
    select: { id: true, title: true, url: true },
    where: { archivedAt: null, audience, organizationId, origin: { not: "upload" } },
  });

  return documents.find((document) => document.url && isSamePage(document.url, url)) ?? null;
}
