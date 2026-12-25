import "server-only";
import { asc, db } from "@zoonk/db";
import { getSession } from "../../users/get-session";
import { siteAddress } from "./host";

export async function getMyCompanies() {
  const account = await getSession();

  if (!account || account.user.isAnonymous || account.user.banned) {
    return null;
  }

  const organizations = await db.query.organizations.findMany({
    columns: { id: true, logo: true, name: true, slug: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: {
      brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
      members: { userId: account.user.id },
    },
    with: { brandSite: { columns: { color: true } } },
  });

  const companies = organizations.flatMap(({ brandSite, id, name, slug, logo }) => {
    const hostname = `${slug}.zoonk.app`;

    return siteAddress(hostname)?.slug === slug
      ? [{ color: brandSite?.color ?? null, hostname, id, logo, name }]
      : [];
  });

  return { companies, name: account.user.name };
}
