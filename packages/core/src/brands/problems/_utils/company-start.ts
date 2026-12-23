import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearningProfileCacheTag,
} from "../../../cache/tags";
import { setActiveGoal } from "../../../goals/_utils/set-active-goal";
import { type LearnerSession } from "../../../users/get-session";
import { saveConsent } from "../../sites/_utils/save-consent";
import { findBrandSubscription } from "../../sites/subscription";

/**
 * On a company's own site nobody gets this far without its notice. At zoonk.com an account accepts
 * it here first, since a subscribed company sees who learns with it: on its page, or with the start
 * itself (`agreed`), as an app asks. A company can't say yes for someone, so a request through its
 * site never does. A guest shares nothing.
 */
export async function findMissingConsent({
  agreed,
  organizationId,
  session,
}: {
  agreed: boolean;
  organizationId: string;
  session: LearnerSession;
}): Promise<string | null> {
  if (session.site || session.user.isAnonymous) {
    return null;
  }

  const [subscription, person, organization] = await Promise.all([
    findBrandSubscription({ organizationId }),
    prisma.brandPerson.findUnique({
      where: { organizationUser: { organizationId, userId: session.user.id } },
    }),
    prisma.organization.findUniqueOrThrow({
      select: { slug: true },
      where: { id: organizationId },
    }),
  ]);

  if (!subscription || person?.consentedAt) {
    return null;
  }

  if (!agreed) {
    return organization.slug;
  }

  await saveConsent({ organizationId, userId: session.user.id });
  return null;
}

/**
 * Opens a plan already under way. Someone who starts at zoonk.com studies there, so their Today
 * turns to it; a company's own site never moves it.
 */
export async function makeCurrent({
  goalId,
  organizationId,
  session,
}: {
  goalId: string;
  organizationId: string;
  session: LearnerSession;
}): Promise<void> {
  const userId = session.user.id;

  await prisma.$transaction(async (tx) => {
    await setActiveGoal(tx, { activeGoalId: goalId, organizationId, userId });

    if (!session.site) {
      await setActiveGoal(tx, { activeGoalId: goalId, userId });
    }
  });

  revalidateCacheTags([
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearningProfileCacheTag(userId),
  ]);
}
