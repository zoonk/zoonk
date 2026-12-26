import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { io } from "next/cache";
import { findActiveSubscriptionForUser } from "../../auth/subscription";
import { readCovers } from "../../learner/facts/plus";
import { readSponsor } from "../../learner/facts/sponsor";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { CURRENT_GOAL, pickCover } from "../../plus/pick-cover";
import { type Cover, findCovers } from "../../teams/cover/find-covers";
import { getLearnerSession } from "../../users/get-session";
import { type EntitlementTier } from "../contract";
import { type ClaimSubject } from "./find-sponsor";

export type EntitlementViewer = {
  /** The companies they work for that pay for what they learn alone, when they have no Plus of their own. */
  covers?: readonly Cover[];
  organizationId?: string;
  isGuest: boolean;
  /** The one of `covers` that pays for what the viewer was read for. */
  payerId?: string;
  tier: EntitlementTier;
  userId: string;
};

/** What screens show. Writes read the plain viewer, afresh. */
export type ShownViewer = EntitlementViewer & {
  /**
   * What decides a mock exam or a call: their own Plus, or a company they work for that covers it (`payerId`). The
   * company whose page they're on pays for neither.
   */
  ownTier: EntitlementTier;
  /** The company paying for what they start: the one whose page they're on, or `payerId`. */
  sponsorId?: string;
};

type Subject = Parameters<typeof pickCover>[1]["subject"];

type Account = Pick<EntitlementViewer, "organizationId" | "userId">;

/**
 * The viewer as they are for one use. A company that gave somebody a language covers only what's in it, so the same
 * person has Plus for one goal and not for another.
 */
export async function forSubject(
  database: TransactionClient,
  viewer: EntitlementViewer,
  subject?: Subject,
): Promise<EntitlementViewer> {
  const { covers, userId } = viewer;

  if (!covers) {
    return viewer;
  }

  const cover = await pickCover(database, { covers, subject, userId });
  return { ...viewer, payerId: cover?.organizationId, tier: cover ? "plus" : "free" };
}

/** Their own Plus comes first, so a company never pays for somebody who already does. */
function toAccountViewer(
  database: TransactionClient,
  {
    account,
    covers,
    hasOwnPlus,
    subject,
  }: { account: Account; covers: readonly Cover[]; hasOwnPlus: boolean; subject?: Subject },
): Promise<EntitlementViewer> {
  const viewer = { ...account, isGuest: false, tier: hasOwnPlus ? "plus" : "free" } as const;

  return forSubject(
    database,
    !hasOwnPlus && covers.length > 0 ? { ...viewer, covers } : viewer,
    subject,
  );
}

async function findAccountViewer(
  database: TransactionClient,
  { account, subject }: { account: Account; subject?: ClaimSubject },
): Promise<EntitlementViewer> {
  const now = new Date();
  const { userId } = account;

  const [own, covers] = await Promise.all([
    findActiveSubscriptionForUser({ client: database, now, userId }),
    findCovers(database, { now, userId }),
  ]);

  return toAccountViewer(database, { account, covers, hasOwnPlus: own !== null, subject });
}

/** Uses a fresh subscription check; callers cannot select the viewer. */
export async function getEntitlementViewer(
  subject?: ClaimSubject,
): Promise<EntitlementViewer | null> {
  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  const account = {
    ...(session.site && { organizationId: session.site.organizationId }),
    userId: session.user.id,
  };

  if (session.user.isAnonymous) {
    return { ...account, isGuest: true, tier: "guest" };
  }

  await io();
  return findAccountViewer(db, { account, subject });
}

/** Internal fresh check for a learner ID from a session or the learner's own write. */
export async function getEntitlementViewerFor(
  userId: string,
  tx?: TransactionClient,
  subject?: ClaimSubject,
): Promise<EntitlementViewer | null> {
  const database = tx ?? db;

  const user = await database.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (!user) {
    return null;
  }

  return user.isAnonymous
    ? { isGuest: true, tier: "guest", userId }
    : findAccountViewer(database, { account: { userId }, subject });
}

/**
 * Display reads only; writes and workflow starts must use the fresh getEntitlementViewer check. Without a goal,
 * it's for the one they're on.
 */
export async function readEntitlementViewer(goalId?: string): Promise<ShownViewer | null> {
  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;
  const organizationId = session.site?.organizationId;
  const account = { ...(organizationId && { organizationId }), userId };

  if (session.user.isAnonymous) {
    return { ...account, isGuest: true, ownTier: "guest", tier: "guest" };
  }

  const [subscription, covers, sponsor] = await Promise.all([
    readActiveSubscription(userId),
    readCovers(userId),
    organizationId ? readSponsor({ organizationId, userId }) : null,
  ]);

  const viewer = await toAccountViewer(db, {
    account,
    covers,
    hasOwnPlus: subscription !== null,
    subject: goalId ? { goalId } : CURRENT_GOAL,
  });

  const sponsorId = sponsor?.organizationId ?? viewer.payerId;

  return {
    ...viewer,
    ...(sponsorId && { sponsorId }),
    ownTier: viewer.tier,
    tier: sponsor ? "plus" : viewer.tier,
  };
}
