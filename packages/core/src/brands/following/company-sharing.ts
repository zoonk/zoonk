import "server-only";
import { endSiteLogins } from "@zoonk/auth/site-login";
import { and, or, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getFollowedBrandsCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { type SharedCompany } from "../directory/contract";
import { lockTeam } from "../team/lock-team";

export type SharedCompanies =
  | { companies: SharedCompany[]; status: "ready" }
  | { status: "unauthorized" };

/**
 * The companies someone agreed to share their details with. One that no longer pays is here too, and
 * one whose page went to another team: it would see them again once it pays, or gets its page back.
 * `getSession` answers nobody on a company's site, so no company learns about another.
 */
export async function listSharedCompanies(): Promise<SharedCompanies> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  cacheTag(getFollowedBrandsCacheTag(userId));

  const companies = await prisma.orm.public.Organization.where((company) =>
    or(
      company.brandPeople.some((person) =>
        and(
          or(person.consentedAt.isNotNull(), person.followAgreedAt.isNotNull()),
          person.userId.eq(userId),
        ),
      ),
      company.brandHandovers.some((handover) =>
        handover.agreements.some((agreement) =>
          and(
            or(agreement.consentedAt.isNotNull(), agreement.followAgreedAt.isNotNull()),
            agreement.userId.eq(userId),
          ),
        ),
      ),
    ),
  )
    .orderBy([(row) => row.name.asc(), (row) => row.id.asc()])
    .select("id", "logo", "name")
    .include("brandSite", (brandSite) => brandSite.select("color"))
    .all();

  return {
    companies: companies.map(({ brandSite, id, logo, name }) => ({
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

  await prisma.transaction(async (tx) => {
    // A page changing hands, or going back, takes the same lock, so it never undoes this.
    await lockTeam(tx, brandId);

    await tx.orm.public.BrandHandoverAgreement.where((row) =>
      and(
        row.handover.some((handover) => handover.organizationId.eq(brandId)),
        row.userId.eq(userId),
      ),
    ).deleteAndCount();

    await tx.orm.public.BrandPerson.where({ organizationId: brandId, userId }).updateAndCount({
      consentedAt: null,
      followAgreedAt: null,
      followedAt: null,
      newsSeenAt: null,
    });

    const domain = await tx.orm.public.BrandDomain.where({ organizationId: brandId })
      .select("hostname", "verifiedAt")
      .first();

    if (domain?.verifiedAt) {
      await endSiteLogins(tx, { hostname: domain.hostname, userId });
    }
  });

  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
  return { status: "ready" };
}
