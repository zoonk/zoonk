import { type BrandDocument, type TransactionClient, db } from "@zoonk/db";
import { isSamePage } from "../../../library/products/site-addresses";

/** What the company already reads at this address for the same people, with or without `www`. */
export async function findSameAddress(
  {
    audience,
    organizationId,
    url,
  }: Pick<BrandDocument, "audience" | "organizationId"> & { url: string },
  client: TransactionClient = db,
): Promise<Pick<BrandDocument, "id" | "state" | "title"> | null> {
  const documents = await client.query.brandDocuments.findMany({
    columns: { id: true, state: true, title: true, url: true },
    where: { archivedAt: { isNull: true }, audience, organizationId, origin: { ne: "upload" } },
  });

  return documents.find((document) => document.url && isSamePage(document.url, url)) ?? null;
}
