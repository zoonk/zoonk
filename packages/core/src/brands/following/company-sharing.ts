import "server-only";
import { endSiteLogins } from "@zoonk/auth/site-login";
import { type BrandPersonWhereInput, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getFollowedBrandsCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { type SharedCompany } from "../directory/contract";

const AGREED: BrandPersonWhereInput = {
  OR: [{ consentedAt: { not: null } }, { followAgreedAt: { not: null } }],
};

export type SharedCompanies =
  | { companies: SharedCompany[]; status: "ready" }
  | { status: "unauthorized" };

/**
 * The companies someone agreed to share their details with. One that no longer pays is here too: it
 * would see them again once it pays. `getSession` answers nobody on a company's site, so no company
 * learns about another.
 */
export async function listSharedCompanies(): Promise<SharedCompanies> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const people = await prisma.brandPerson.findMany({
    orderBy: [{ organization: { name: "asc" } }, { organizationId: "asc" }],
    select: {
      organization: {
        select: { brandSite: { select: { color: true } }, id: true, logo: true, name: true },
      },
    },
    where: { ...AGREED, userId: session.user.id },
  });

  return {
    companies: people.map(({ organization: { brandSite, id, logo, name } }) => ({
      color: brandSite?.color ?? null,
      id,
      logo,
      name,
    })),
    status: "ready",
  };
}

/**
 * Takes back everything someone agreed to with one company, which stops seeing them at once, and
 * logs them out of its own address. Their plans stay. Its site asks again if they come back.
 */
export async function stopSharingWithCompany({
  brandId,
}: {
  brandId: string;
}): Promise<{ status: "ready" | "unauthorized" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  await prisma.$transaction(async (tx) => {
    await tx.brandPerson.updateMany({
      data: { consentedAt: null, followAgreedAt: null, followedAt: null, newsSeenAt: null },
      where: { organizationId: brandId, userId },
    });

    const domain = await tx.brandDomain.findUnique({
      select: { hostname: true, verifiedAt: true },
      where: { organizationId: brandId },
    });

    if (domain?.verifiedAt) {
      await endSiteLogins(tx, { hostname: domain.hostname, userId });
    }
  });

  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
  return { status: "ready" };
}
