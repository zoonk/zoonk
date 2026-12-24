import { type BrandDocumentWhereInput, DbNull, type TransactionClient } from "@zoonk/db";
import { DOCUMENT_USES } from "../documents/contract";
import { listOwnWebsites } from "./own-websites";

/**
 * These websites stop counting as their company's, and what came from them leaves its page. They stay
 * connected, so whoever still runs one can show it again. Returns the companies whose pages changed.
 */
async function dropProofs(
  tx: TransactionClient,
  where: BrandDocumentWhereInput,
): Promise<string[]> {
  const websites = await tx.brandDocument.findMany({
    select: { id: true, organizationId: true },
    where: { ...where, AND: { provedDomain: { not: null } } },
  });

  const ids = websites.map((website) => website.id);

  await tx.brandDocument.updateMany({
    data: { findings: DbNull, proof: null, provedAt: null, provedDomain: null },
    where: { id: { in: ids } },
  });

  await tx.product.updateMany({
    data: { archivedAt: new Date() },
    where: { archivedAt: null, websiteDocumentId: { in: ids } },
  });

  return [...new Set(websites.map((website) => website.organizationId))];
}

/**
 * A mailbox at a domain shows only that someone worked there, and links that two websites name each other. Whoever shows they run the domain takes
 * it back from any other company that connected it with one.
 */
export function takeBackDomain(
  tx: TransactionClient,
  { domain, organizationId }: { domain: string; organizationId: string },
): Promise<string[]> {
  return dropProofs(tx, {
    organizationId: { not: organizationId },
    proof: { in: ["email", "link"] },
    provedDomain: domain,
  });
}

/**
 * The people who connected these other domains don't run this page anymore, so nothing of them reaches
 * its next team's products or lessons. Websites under the page's own domain stay.
 */
export async function dropTeamWebsites(
  tx: TransactionClient,
  organizationId: string,
): Promise<void> {
  await dropProofs(tx, { organizationId });
  const { websites } = await listOwnWebsites(organizationId, tx);

  await tx.brandDocument.updateMany({
    data: { archivedAt: new Date() },
    where: {
      ...DOCUMENT_USES.product,
      archivedAt: null,
      id: { notIn: websites.map(({ id }) => id) },
      isMain: false,
      organizationId,
      origin: "site",
    },
  });
}
