import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { isHostedHelp, toRegistrableDomain } from "../../library/products/registrable-domain";
import { readDocumentPage } from "../documents/_utils/document-page";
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

/** Read from its front page alone: anyone can write a link into a question or a comment further in. */
async function linksTo(domain: string, ownDomain: string): Promise<boolean> {
  const front = `https://${domain}/`;
  const home = await readDocumentPage({ base: front, url: front });

  return (
    home.status === "read" &&
    toRegistrableDomain(home.page.url) === domain &&
    home.links.some((link) => toRegistrableDomain(link) === ownDomain)
  );
}

/**
 * A hosted help center is the company's own when each links to the other: only whoever runs the website
 * could put one link there, and only whoever runs the help center the other. Nobody has a mailbox at
 * the host to show it with. Says whether it counts from now on.
 */
export async function proveByLinks({
  documentId,
  organizationId,
  ownDomain,
  url,
}: {
  documentId: string;
  organizationId: string;
  /** The website's the company proved. */
  ownDomain: string | null;
  url: string;
}): Promise<boolean> {
  const domain = toRegistrableDomain(url);

  if (!domain || !ownDomain || !(await linksTo(domain, ownDomain))) {
    return false;
  }

  return db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    if (await isRunByAnother({ domain, organizationId }, tx)) {
      return false;
    }

    const count =
      (
        await tx
          .update(tables.brandDocuments)
          .set({ proof: "link", provedAt: new Date(), provedDomain: domain })
          .where(
            matching.brandDocuments({
              archivedAt: { isNull: true },
              id: documentId,
              organizationId,
              provedDomain: { isNull: true },
            }),
          )
      ).rowCount ?? 0;

    return count > 0;
  });
}
