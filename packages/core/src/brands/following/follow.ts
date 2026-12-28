import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getFollowedBrandsCacheTag } from "../../cache/tags";
import { getLearnerSession } from "../../users/get-session";
import { getPublicBrandWhere } from "../directory/list-brands";
import { findBrandSubscription } from "../sites/subscription";
import { lockTeam } from "../team/lock-team";
import { LIVE_FOLLOW, endAgreementWithoutFollows } from "./_utils/follows-of";

/** What someone follows. A person has no page to follow yet. */
export type FollowTarget = { id: string; kind: "brand" | "person" | "product" };

export type FollowResult = { status: "agreementNeeded" | "notFound" | "ready" | "unauthorized" };

/** The company a target is, or belongs to. */
async function findCompany({ id, kind }: FollowTarget): Promise<string | null> {
  if (kind === "person" || !isUuid(id)) {
    return null;
  }

  if (kind === "brand") {
    return id;
  }

  const product = await db.query.products.findFirst({
    columns: { organizationId: true },
    where: { id },
  });

  return product?.organizationId ?? null;
}

function toFollow({ id, kind }: FollowTarget) {
  return kind === "product" ? { productId: id } : { organizationId: id };
}

/** Who asks and whose page it is; on a company's own site, only that company's. */
async function readTie(target: FollowTarget) {
  const learner = await getLearnerSession();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  const organizationId = await findCompany(target);

  if (!organizationId || (learner.site && learner.site.organizationId !== organizationId)) {
    return { status: "notFound" as const };
  }

  return {
    follow: { ...toFollow(target), userId: learner.user.id },
    isGuest: Boolean(learner.user.isAnonymous),
    status: "ready" as const,
    tie: { organizationId, userId: learner.user.id },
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

/** Whether anyone can open the page someone wants to follow. */
async function isPublic({
  organizationId,
  target,
}: {
  organizationId: string;
  target: FollowTarget;
}): Promise<boolean> {
  const brand = await db.query.organizations.findFirst({
    columns: { id: true },
    where: {
      AND: [getPublicBrandWhere()],
      id: organizationId,
      ...(target.kind === "product" && {
        products: { archivedAt: { isNull: true }, id: target.id },
      }),
    },
  });

  return brand !== undefined;
}

export type FollowState =
  | { following: boolean; needsAgreement: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** What a page needs to draw its Follow button. */
export async function getFollow(target: FollowTarget): Promise<FollowState> {
  "use cache: private";

  const found = await readTie(target);

  if (found.status !== "ready") {
    return found;
  }

  const { follow, isGuest, tie } = found;
  cacheTag(getFollowedBrandsCacheTag(tie.userId));

  const [canOpen, subscription, person, followed] = await Promise.all([
    isPublic({ organizationId: tie.organizationId, target }),
    findBrandSubscription({ organizationId: tie.organizationId }),
    db.query.brandPeople.findFirst({ where: { ...tie } }),
    db.query.follows.findFirst({ columns: { id: true }, where: { ...follow, ...LIVE_FOLLOW } }),
  ]);

  return canOpen
    ? {
        following: followed !== undefined,
        needsAgreement: needsAgreement({ isGuest, person, subscription }),
        status: "ready",
      }
    : { status: "notFound" };
}

async function agree(
  tx: TransactionClient,
  tie: { organizationId: string; userId: string },
): Promise<void> {
  await tx.insert(tables.brandPeople).values(tie).onConflictDoNothing();

  await tx
    .update(tables.brandPeople)
    .set({ followAgreedAt: new Date() })
    .where(matching.brandPeople({ ...tie, followAgreedAt: { isNull: true } }));
}

/**
 * A company that subscribes sees who follows it or a product of its, so an account agrees to that
 * first, once for all its pages. A guest has no name or email to share.
 */
export async function follow({
  agreed = false,
  target,
}: {
  agreed?: boolean;
  target: FollowTarget;
}): Promise<FollowResult> {
  const found = await readTie(target);

  if (found.status !== "ready") {
    return found;
  }

  const { isGuest, tie } = found;

  const [canOpen, subscription, person] = await Promise.all([
    isPublic({ organizationId: tie.organizationId, target }),
    findBrandSubscription({ organizationId: tie.organizationId }),
    db.query.brandPeople.findFirst({ where: { ...tie } }),
  ]);

  if (!canOpen) {
    return { status: "notFound" };
  }

  if (!agreed && needsAgreement({ isGuest, person, subscription })) {
    return { status: "agreementNeeded" };
  }

  await db.transaction(async (tx) => {
    // A page changing hands takes the same lock, so nobody agrees with a team that's gone.
    await lockTeam(tx, tie.organizationId);
    await tx.insert(tables.follows).values(found.follow).onConflictDoNothing();

    if (agreed && subscription && !isGuest) {
      await agree(tx, tie);
    }
  });

  revalidateCacheTags([getFollowedBrandsCacheTag(tie.userId)]);
  return { status: "ready" };
}

/**
 * The company stops seeing someone who only followed it once they follow none of its pages; what they
 * agreed to on its site stays.
 */
export async function unfollow(target: FollowTarget): Promise<FollowResult> {
  const found = await readTie(target);

  if (found.status !== "ready") {
    return found;
  }

  const { tie } = found;

  await db.transaction(async (tx) => {
    await lockTeam(tx, tie.organizationId);

    // The one kept for a last team goes with it.
    await tx.delete(tables.follows).where(matching.follows(found.follow));
    await endAgreementWithoutFollows(tx, tie);
  });

  revalidateCacheTags([getFollowedBrandsCacheTag(tie.userId)]);
  return { status: "ready" };
}

/** They opened the newest thing from what they follow, so it's no longer new to them. */
export async function markNewsSeen(target: FollowTarget): Promise<FollowResult> {
  const found = await readTie(target);

  if (found.status !== "ready") {
    return found;
  }

  const seen = await db
    .update(tables.follows)
    .set({ seenAt: new Date() })
    .where(matching.follows({ ...found.follow, ...LIVE_FOLLOW }));

  if ((seen.rowCount ?? 0) === 0) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getFollowedBrandsCacheTag(found.tie.userId)]);
  return { status: "ready" };
}
