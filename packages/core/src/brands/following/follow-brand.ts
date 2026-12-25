import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getFollowedBrandsCacheTag } from "../../cache/tags";
import { getLearnerSession } from "../../users/get-session";
import { getPublicBrandWhere } from "../directory/list-brands";
import { findBrandSubscription } from "../sites/subscription";
import { lockTeam } from "../team/lock-team";

export type FollowBrandResult = {
  status: "agreementNeeded" | "notFound" | "ready" | "unauthorized";
};

/** Who asks and which brand; on a company's own site, only that company's. */
async function readTie(brandId: string) {
  const learner = await getLearnerSession();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(brandId) || (learner.site && learner.site.organizationId !== brandId)) {
    return { status: "notFound" as const };
  }

  return {
    isGuest: Boolean(learner.user.isAnonymous),
    organizationUser: { organizationId: brandId, userId: learner.user.id },
    status: "ready" as const,
  };
}

/** Following shares a name and an email with a company that subscribes, once the person accepts. */
function needsAgreement({
  isGuest,
  person,
  subscription,
}: {
  isGuest: boolean;
  person: { consentedAt: Date | null; followAgreedAt: Date | null } | undefined;
  subscription: { id: string } | null;
}): boolean {
  return Boolean(subscription) && !isGuest && !person?.consentedAt && !person?.followAgreedAt;
}

function findPublicBrand(id: string) {
  return db.query.organizations
    .findFirst({ columns: { id: true }, where: { AND: [getPublicBrandWhere()], id } })
    .then((row) => row ?? null);
}

export type BrandFollow =
  | { following: boolean; needsAgreement: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** What a page about one brand needs to draw its Follow button. */
export async function getBrandFollow({ brandId }: { brandId: string }): Promise<BrandFollow> {
  "use cache: private";

  const tie = await readTie(brandId);

  if (tie.status !== "ready") {
    return tie;
  }

  cacheTag(getFollowedBrandsCacheTag(tie.organizationUser.userId));

  const [brand, subscription, person] = await Promise.all([
    findPublicBrand(brandId),
    findBrandSubscription({ organizationId: brandId }),
    db.query.brandPeople.findFirst({ where: { ...tie.organizationUser } }),
  ]);

  return brand
    ? {
        following: Boolean(person?.followedAt),
        needsAgreement: needsAgreement({ isGuest: tie.isGuest, person, subscription }),
        status: "ready",
      }
    : { status: "notFound" };
}

/**
 * A company that subscribes sees who follows it, so an account agrees to that first. A guest has no
 * name or email to share.
 */
export async function followBrand({
  agreed = false,
  brandId,
}: {
  agreed?: boolean;
  brandId: string;
}): Promise<FollowBrandResult> {
  const tie = await readTie(brandId);

  if (tie.status !== "ready") {
    return tie;
  }

  const { isGuest, organizationUser } = tie;

  const [brand, subscription, person] = await Promise.all([
    findPublicBrand(brandId),
    findBrandSubscription({ organizationId: brandId }),
    db.query.brandPeople.findFirst({ where: { ...organizationUser } }),
  ]);

  if (!brand) {
    return { status: "notFound" };
  }

  const shares = Boolean(subscription) && !isGuest;

  if (!agreed && needsAgreement({ isGuest, person, subscription })) {
    return { status: "agreementNeeded" };
  }

  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(tables.brandPeople).values(organizationUser).onConflictDoNothing();

    await tx
      .update(tables.brandPeople)
      .set({ followedAt: now })
      .where(matching.brandPeople({ ...organizationUser, followedAt: { isNull: true } }));

    if (shares && agreed) {
      await tx
        .update(tables.brandPeople)
        .set({ followAgreedAt: now })
        .where(matching.brandPeople({ ...organizationUser, followAgreedAt: { isNull: true } }));
    }
  });

  revalidateCacheTags([getFollowedBrandsCacheTag(organizationUser.userId)]);
  return { status: "ready" };
}

/** The company stops seeing someone who only followed it; what they agreed to on its site stays. */
export async function unfollowBrand({ brandId }: { brandId: string }): Promise<FollowBrandResult> {
  const tie = await readTie(brandId);

  if (tie.status !== "ready") {
    return tie;
  }

  const { userId } = tie.organizationUser;
  const data = { followAgreedAt: null, followedAt: null, newsSeenAt: null };

  await db.transaction(async (tx) => {
    await lockTeam(tx, brandId);
    await tx.update(tables.brandPeople).set(data).where(matching.brandPeople(tie.organizationUser));

    await tx
      .update(tables.brandHandoverAgreements)
      .set(data)
      .where(matching.brandHandoverAgreements({ handover: { organizationId: brandId }, userId }));
  });

  revalidateCacheTags([getFollowedBrandsCacheTag(userId)]);
  return { status: "ready" };
}

/** They opened the brand's newest thing, so it's no longer new to them. */
export async function markBrandNewsSeen({
  brandId,
}: {
  brandId: string;
}): Promise<FollowBrandResult> {
  const tie = await readTie(brandId);

  if (tie.status !== "ready") {
    return tie;
  }

  const seen = await db
    .update(tables.brandPeople)
    .set({ newsSeenAt: new Date() })
    .where(matching.brandPeople({ ...tie.organizationUser, followedAt: { isNotNull: true } }));

  if ((seen.rowCount ?? 0) === 0) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getFollowedBrandsCacheTag(tie.organizationUser.userId)]);
  return { status: "ready" };
}
