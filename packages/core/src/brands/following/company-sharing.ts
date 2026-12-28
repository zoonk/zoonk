import "server-only";
import { endSiteLogins } from "@zoonk/auth/site-login";
import { type Filter, asc, db, matching, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getFollowedBrandsCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { type SharedCompany } from "../directory/contract";
import { lockTeam } from "../team/lock-team";
import { endFollows } from "./_utils/follows-of";

const AGREED = {
  OR: [{ consentedAt: { isNotNull: true } }, { followAgreedAt: { isNotNull: true } }],
} satisfies Filter<"brandPeople">;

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

  cacheTag(getFollowedBrandsCacheTag(session.user.id));

  const agreed = { ...AGREED, userId: session.user.id };

  const companies = await db.query.organizations.findMany({
    columns: { id: true, logo: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { OR: [{ brandPeople: agreed }, { brandHandovers: { agreements: agreed } }] },
    with: { brandSite: { columns: { color: true } } },
  });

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

  await db.transaction(async (tx) => {
    // A page changing hands, or going back, takes the same lock, so it never undoes this.
    await lockTeam(tx, brandId);

    await tx
      .delete(tables.brandHandoverAgreements)
      .where(matching.brandHandoverAgreements({ handover: { organizationId: brandId }, userId }));

    await tx
      .update(tables.brandPeople)
      .set({ consentedAt: null, followAgreedAt: null })
      .where(matching.brandPeople({ organizationId: brandId, userId }));

    await endFollows(tx, { organizationId: brandId, userId });

    const domain = await tx.query.brandDomains.findFirst({
      columns: { hostname: true, verifiedAt: true },
      where: { organizationId: brandId },
    });

    if (domain?.verifiedAt) {
      await endSiteLogins(tx, { hostname: domain.hostname, userId });
    }
  });

  revalidateCacheTags([getAllowanceCacheTag(userId), getFollowedBrandsCacheTag(userId)]);
  return { status: "ready" };
}
