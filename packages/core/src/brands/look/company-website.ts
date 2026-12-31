import "server-only";
import { type Filter, db } from "@zoonk/db";

/** Where a company's own website is. Null for one that named none. */
export async function findCompanyWebsite(
  organizationId: string,
  site?: Filter<"brandSites">,
): Promise<string | null> {
  const company = await db.query.organizations.findFirst({
    columns: { domain: true, website: true },
    where: { ...(site && { brandSite: site }), id: organizationId },
  });

  return company?.website ?? (company?.domain ? `https://${company.domain}/` : null);
}
