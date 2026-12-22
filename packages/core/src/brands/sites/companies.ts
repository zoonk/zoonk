import "server-only";
import { prisma } from "@zoonk/db";
import { getSession } from "../../users/get-session";
import { siteAddress } from "./host";

export async function getMyCompanies() {
  const account = await getSession();

  if (!account || account.user.isAnonymous || account.user.banned) {
    return null;
  }

  const organizations = await prisma.organization.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      brandSite: { select: { color: true } },
      id: true,
      logo: true,
      name: true,
      slug: true,
    },
    where: {
      brandSite: { claimedAt: { not: null }, removedAt: null },
      members: { some: { userId: account.user.id } },
    },
  });

  const companies = organizations.flatMap(({ brandSite, id, name, slug, logo }) => {
    const hostname = `${slug}.zoonk.app`;

    return siteAddress(hostname)?.slug === slug
      ? [{ color: brandSite?.color ?? null, hostname, id, logo, name }]
      : [];
  });

  return { companies, name: account.user.name };
}
