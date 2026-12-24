import "server-only";
import { and, prisma } from "@zoonk/db";
import { getSession } from "../../users/get-session";
import { siteAddress } from "./host";

export async function getMyCompanies() {
  const account = await getSession();

  if (!account || account.user.isAnonymous || account.user.banned) {
    return null;
  }

  const organizations = await prisma.orm.public.Organization.where((row) =>
    and(
      row.brandSite.some((brandSite) =>
        and(brandSite.claimedAt.isNotNull(), brandSite.removedAt.isNull()),
      ),
      row.members.some((member) => member.userId.eq(account.user.id)),
    ),
  )
    .orderBy([(row) => row.name.asc(), (row) => row.id.asc()])
    .select("id", "logo", "name", "slug")
    .include("brandSite", (brandSite) => brandSite.select("color"))
    .all();

  const companies = organizations.flatMap(({ brandSite, id, name, slug, logo }) => {
    const hostname = `${slug}.zoonk.app`;

    return siteAddress(hostname)?.slug === slug
      ? [{ color: brandSite?.color ?? null, hostname, id, logo, name }]
      : [];
  });

  return { companies, name: account.user.name };
}
