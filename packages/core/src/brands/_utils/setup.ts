import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandRefusal, getBrandActor } from "./brand-actor";

/**
 * What a company can have read before its academy is live, at our cost: plenty for a good one, and
 * too little to be worth anything else. A source it took out still counts, so taking some out and
 * adding others never goes past it.
 */
export const SETUP_LIMITS = {
  /**
   * Of one website, help center or folder, whose rest is read once the company subscribes, and of
   * one scanned file.
   */
  pages: 100,
  /** Besides the website it typed. */
  sources: 10,
} as const;

/** Its company runs it, hasn't gone live and doesn't pay yet, so what's read for it is at our cost. */
export async function isInSetup(
  organizationId: string,
  db: TransactionClient = prisma,
): Promise<boolean> {
  const [site, subscription] = await Promise.all([
    db.brandSite.findUnique({
      select: { id: true },
      where: { claimedAt: { not: null }, organizationId, removedAt: null, state: { not: "ready" } },
    }),
    findBrandSubscription({ db, organizationId }),
  ]);

  return site !== null && subscription === null;
}

export async function hasSetupRoom(
  organizationId: string,
  db: TransactionClient = prisma,
): Promise<boolean> {
  const added = await db.brandDocument.count({ where: { isMain: false, organizationId } });
  return added < SETUP_LIMITS.sources;
}

/**
 * Someone changing what the company's courses are written from. It takes a subscription, except while
 * the company sets up its academy, which `SETUP_LIMITS` bounds.
 */
export async function getSourceEditor({ organizationId }: { organizationId?: string }) {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor satisfies BrandRefusal;
  }

  const { organizationId: company } = actor;

  if (await isInSetup(company)) {
    return { ...actor, inSetup: true };
  }

  return (await findBrandSubscription({ organizationId: company }))
    ? { ...actor, inSetup: false }
    : { status: "subscriptionNeeded" as const };
}
