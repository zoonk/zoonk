import "server-only";
import { prisma } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { isHostedHelp, toRegistrableDomain } from "../../library/products/registrable-domain";
import { isRunByAnother } from "./prove-website";

/** Whether the company's website links to this hosted help center, which may then show it's its own. */
export function isLinkedHelp({
  linkedSites,
  url,
}: {
  linkedSites: readonly string[];
  url: string;
}): boolean {
  const domain = toRegistrableDomain(url);
  return isHostedHelp(url) && linkedSites.some((site) => toRegistrableDomain(site) === domain);
}

/**
 * A hosted help center is the company's own when each links to the other: only whoever runs the website
 * could put one link there, and only whoever runs the help center the other. Nobody has a mailbox at
 * the host to show it with. Says whether it counts from now on.
 */
export async function proveByLinks({
  documentId,
  links,
  organizationId,
  ownDomain,
  url,
}: {
  documentId: string;
  /** What the help center's first page links to. */
  links: readonly string[];
  organizationId: string;
  /** The website's the company proved. */
  ownDomain: string | null;
  url: string;
}): Promise<boolean> {
  const domain = toRegistrableDomain(url);
  const linksBack = links.some((link) => toRegistrableDomain(link) === ownDomain);

  if (!domain || !ownDomain || !linksBack) {
    return false;
  }

  return prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    if (await isRunByAnother({ domain, organizationId }, tx)) {
      return false;
    }

    const { count } = await tx.brandDocument.updateMany({
      data: { proof: "link", provedAt: new Date(), provedDomain: domain },
      where: { archivedAt: null, id: documentId, organizationId, provedDomain: null },
    });

    return count > 0;
  });
}
