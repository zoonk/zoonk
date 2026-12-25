import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { DOCUMENT_USES } from "../documents/contract";
import { listOwnWebsites } from "./own-websites";

/**
 * These websites stop counting as their company's, and what came from them leaves its page. They stay
 * connected, so whoever still runs one can show it again. Returns the companies whose pages changed.
 */
async function dropProofs(
  tx: TransactionClient,
  where: Filter<"brandDocuments">,
): Promise<string[]> {
  const websites = await tx.query.brandDocuments.findMany({
    columns: { id: true, organizationId: true },
    where: { ...where, AND: [{ provedDomain: { isNotNull: true } }] },
  });

  const ids = websites.map((website) => website.id);

  await tx
    .update(tables.brandDocuments)
    .set({ findings: null, proof: null, provedAt: null, provedDomain: null })
    .where(matching.brandDocuments({ id: { in: [...ids] } }));

  await tx
    .update(tables.products)
    .set({ archivedAt: new Date() })
    .where(
      matching.products({ archivedAt: { isNull: true }, websiteDocumentId: { in: [...ids] } }),
    );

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
    organizationId: { ne: organizationId },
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

  await tx
    .update(tables.brandDocuments)
    .set({ archivedAt: new Date() })
    .where(
      matching.brandDocuments({
        ...DOCUMENT_USES.product,
        archivedAt: { isNull: true },
        id: { notIn: websites.map(({ id }) => id) },
        isMain: false,
        organizationId,
        origin: "site",
      }),
    );
}
