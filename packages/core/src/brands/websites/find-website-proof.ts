import { type BrandDocument, type TransactionClient } from "@zoonk/db";
import { isHostedHelp, toRegistrableDomain } from "../../library/products/registrable-domain";
import { isRunByAnother } from "./prove-website";

type Proof = Pick<BrandDocument, "proof" | "provedAt" | "provedDomain">;

/**
 * What already shows that an address is the company's as it connects it: a domain it proved once, or a
 * hosted help center its own website links to. Only whoever runs that website could put the link there,
 * and nobody has a mailbox at the host.
 */
export async function findWebsiteProof(
  tx: TransactionClient,
  { organizationId, url }: { organizationId: string; url: string },
): Promise<Proof | null> {
  const domain = toRegistrableDomain(url);

  if (!domain) {
    return null;
  }

  const [earlier, site] = await Promise.all([
    tx.brandDocument.findFirst({
      orderBy: { provedAt: "desc" },
      select: { proof: true, provedAt: true, provedDomain: true },
      where: { organizationId, provedDomain: domain },
    }),
    tx.brandSite.findUnique({ select: { linkedSites: true }, where: { organizationId } }),
  ]);

  if (earlier) {
    return earlier;
  }

  const isLinked =
    isHostedHelp(url) &&
    site?.linkedSites.some((address) => toRegistrableDomain(address) === domain);

  return isLinked && !(await isRunByAnother({ domain, organizationId }, tx))
    ? { proof: "link", provedAt: new Date(), provedDomain: domain }
    : null;
}
