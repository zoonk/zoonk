import { type BrandDocumentWhereInput, DbNull, type TransactionClient } from "@zoonk/db";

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
 * A mailbox at a domain shows only that someone worked there. Whoever shows they run the domain takes
 * it back from any other company that connected it with one.
 */
export function takeBackDomain(
  tx: TransactionClient,
  { domain, organizationId }: { domain: string; organizationId: string },
): Promise<string[]> {
  return dropProofs(tx, {
    organizationId: { not: organizationId },
    proof: "email",
    provedDomain: domain,
  });
}

/** The people who showed these other domains were theirs don't run this page anymore. */
export function dropTeamProofs(tx: TransactionClient, organizationId: string): Promise<string[]> {
  return dropProofs(tx, { organizationId });
}
