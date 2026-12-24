import "server-only";
import { and, prisma } from "@zoonk/db";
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
  person: { consentedAt: Date | null; followAgreedAt: Date | null } | null;
  subscription: { id: string } | null;
}): boolean {
  return Boolean(subscription) && !isGuest && !person?.consentedAt && !person?.followAgreedAt;
}

function findPublicBrand(id: string) {
  return prisma.orm.public.Organization.where({ id })
    .where(getPublicBrandWhere())
    .select("id")
    .first();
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
    prisma.orm.public.BrandPerson.where(tie.organizationUser).first(),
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
    prisma.orm.public.BrandPerson.where(organizationUser).first(),
  ]);

  if (!brand) {
    return { status: "notFound" };
  }

  const shares = Boolean(subscription) && !isGuest;

  if (!agreed && needsAgreement({ isGuest, person, subscription })) {
    return { status: "agreementNeeded" };
  }

  const now = new Date();

  await prisma.transaction(async (tx) => {
    const { BrandPerson } = tx.orm.public;
    await BrandPerson.createAndCount([organizationUser], { onConflict: "skip" });

    await BrandPerson.where({ ...organizationUser, followedAt: null }).updateAndCount({
      followedAt: now,
    });

    if (shares && agreed) {
      await BrandPerson.where({ ...organizationUser, followAgreedAt: null }).updateAndCount({
        followAgreedAt: now,
      });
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

  await prisma.transaction(async (tx) => {
    await lockTeam(tx, brandId);
    await tx.orm.public.BrandPerson.where(tie.organizationUser).updateAndCount(data);

    await tx.orm.public.BrandHandoverAgreement.where((row) =>
      and(
        row.handover.some((handover) => handover.organizationId.eq(brandId)),
        row.userId.eq(userId),
      ),
    ).updateAndCount(data);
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

  const seen = await prisma.orm.public.BrandPerson.where(tie.organizationUser)
    .where((person) => person.followedAt.isNotNull())
    .updateAndCount({ newsSeenAt: new Date() });

  if (seen === 0) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getFollowedBrandsCacheTag(tie.organizationUser.userId)]);
  return { status: "ready" };
}
