import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { isPrivateSite } from "./private-site";

/** Whether only its team may read what a company has, since its academy isn't live yet. */
export async function isPrivateCompany(organizationId: string): Promise<boolean> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const site = await prisma.brandSite.findUnique({ where: { organizationId } });
  return site !== null && isPrivateSite({ claimed: site.claimedAt !== null, state: site.state });
}
