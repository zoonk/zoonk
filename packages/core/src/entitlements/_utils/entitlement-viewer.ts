import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { findActiveSubscription, findActiveSubscriptionForUser } from "../../auth/subscription";
import { readSponsor } from "../../learner/facts/sponsor";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { getLearnerSession } from "../../users/get-session";
import { type EntitlementTier } from "../contract";

export type EntitlementViewer = {
  organizationId?: string;
  isGuest: boolean;
  tier: EntitlementTier;
  userId: string;
};

export type ShownViewer = EntitlementViewer & {
  /** What they have without a company, which never pays for a mock exam or a call. */
  ownTier: EntitlementTier;
  /** The company paying for what they start on its site. */
  sponsorId?: string;
};

/** Uses a fresh subscription check; callers cannot select the viewer. */
export async function getEntitlementViewer(): Promise<EntitlementViewer | null> {
  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  if (session.user.isAnonymous) {
    return {
      ...(session.site && { organizationId: session.site.organizationId }),
      isGuest: true,
      tier: "guest",
      userId,
    };
  }

  const tier = (await findActiveSubscription(userId)) ? "plus" : "free";

  return {
    ...(session.site && { organizationId: session.site.organizationId }),
    isGuest: false,
    tier,
    userId,
  };
}

/** Internal fresh check for a learner ID from a session or the learner's own write. */
export async function getEntitlementViewerFor(
  userId: string,
  tx?: TransactionClient,
): Promise<EntitlementViewer | null> {
  const user = await (tx ?? db).query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user) {
    return null;
  }

  if (user.isAnonymous) {
    return { isGuest: true, tier: "guest", userId };
  }

  const subscription = tx
    ? await findActiveSubscriptionForUser({ client: tx, now: new Date(), userId })
    : await findActiveSubscription(userId);

  return { isGuest: false, tier: subscription ? "plus" : "free", userId };
}

/** Display reads only; writes and workflow starts must use the fresh getEntitlementViewer check. */
export async function readEntitlementViewer(): Promise<ShownViewer | null> {
  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  if (session.user.isAnonymous) {
    return {
      ...(session.site && { organizationId: session.site.organizationId }),
      isGuest: true,
      ownTier: "guest",
      tier: "guest",
      userId,
    };
  }

  const organizationId = session.site?.organizationId;

  const [subscription, sponsor] = await Promise.all([
    readActiveSubscription(userId),
    organizationId ? readSponsor({ organizationId, userId }) : null,
  ]);

  return {
    ...(organizationId && { organizationId }),
    ...(sponsor && { sponsorId: sponsor.organizationId }),
    isGuest: false,
    ownTier: subscription ? "plus" : "free",
    tier: subscription || sponsor ? "plus" : "free",
    userId,
  };
}
