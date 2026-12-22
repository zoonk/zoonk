import "server-only";
import { prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getFollowedBrandsCacheTag } from "../../cache/tags";
import { getLearnerSession } from "../../users/get-session";
import { getProductCourseWhere } from "../directory/list-brands";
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

/** Any brand with a public page. */
function findPublicBrand(id: string) {
  return prisma.organization.findFirst({
    select: { id: true },
    where: {
      AND: {
        OR: [
          { brandSite: { claimedAt: { not: null }, removedAt: null, state: "ready" } },
          {
            OR: [{ brandSite: null }, { brandSite: { removedAt: null } }],
            courses: { some: getProductCourseWhere() },
          },
        ],
      },
      id,
      kind: "brand",
      slug: { not: AI_ORG_SLUG },
    },
  });
}

export type BrandFollow =
  | { following: boolean; needsAgreement: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** What a page about one brand needs to draw its Follow button. */
export async function getBrandFollow({ brandId }: { brandId: string }): Promise<BrandFollow> {
  const tie = await readTie(brandId);

  if (tie.status !== "ready") {
    return tie;
  }

  const [brand, subscription, person] = await Promise.all([
    findPublicBrand(brandId),
    findBrandSubscription({ organizationId: brandId }),
    prisma.brandPerson.findUnique({ where: { organizationUser: tie.organizationUser } }),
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
    prisma.brandPerson.findUnique({ where: { organizationUser } }),
  ]);

  if (!brand) {
    return { status: "notFound" };
  }

  const shares = Boolean(subscription) && !isGuest;

  if (!agreed && needsAgreement({ isGuest, person, subscription })) {
    return { status: "agreementNeeded" };
  }

  const now = new Date();

  await prisma.$transaction([
    prisma.brandPerson.createMany({ data: [organizationUser], skipDuplicates: true }),
    prisma.brandPerson.updateMany({
      data: { followedAt: now },
      where: { ...organizationUser, followedAt: null },
    }),
    ...(shares && agreed
      ? [
          prisma.brandPerson.updateMany({
            data: { followAgreedAt: now },
            where: { ...organizationUser, followAgreedAt: null },
          }),
        ]
      : []),
  ]);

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

  await prisma.$transaction(async (tx) => {
    await lockTeam(tx, brandId);
    await tx.brandPerson.updateMany({ data, where: tie.organizationUser });

    await tx.brandHandoverAgreement.updateMany({
      data,
      where: { handover: { organizationId: brandId }, userId },
    });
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

  const seen = await prisma.brandPerson.updateMany({
    data: { newsSeenAt: new Date() },
    where: { ...tie.organizationUser, followedAt: { not: null } },
  });

  if (seen.count === 0) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getFollowedBrandsCacheTag(tie.organizationUser.userId)]);
  return { status: "ready" };
}
