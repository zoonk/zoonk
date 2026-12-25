import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandRefusal, getBrandActor } from "./brand-actor";
import { countOnceToday } from "./daily-count";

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
  /** Asking for one again, or putting one back, which can be anyone's website. */
  rereadsADay: 10,
  /** Besides the website it typed. */
  sources: 10,
  /** Places for a file, whether or not one is ever sent there. */
  uploadsADay: 30,
} as const;

/** Its company runs it, hasn't gone live and doesn't pay yet, so what's read for it is at our cost. */
export async function isInSetup(
  organizationId: string,
  client: TransactionClient = db,
): Promise<boolean> {
  const [site, subscription] = await Promise.all([
    client.query.brandSites.findFirst({
      columns: { id: true },
      where: {
        claimedAt: { isNotNull: true },
        organizationId,
        removedAt: { isNull: true },
        state: { ne: "ready" },
      },
    }),
    findBrandSubscription({ db: client, organizationId }),
  ]);

  return site !== undefined && subscription === null;
}

export async function hasSetupRoom(
  organizationId: string,
  client: TransactionClient = db,
): Promise<boolean> {
  const added = await client.$count(
    tables.brandDocuments,
    matching.brandDocuments({ isMain: false, organizationId }),
  );

  return added < SETUP_LIMITS.sources;
}

/** Counts one more of what a company setting up may ask for only so often. One that pays has no such limit. */
export async function claimSetupUse(
  tx: TransactionClient,
  { limit, organizationId }: { limit: "rereadsADay" | "uploadsADay"; organizationId: string },
): Promise<boolean> {
  await lockBrandProducts(tx, organizationId);

  return (
    !(await isInSetup(organizationId, tx)) ||
    countOnceToday(tx, { key: `setup-${limit}:${organizationId}`, limit: SETUP_LIMITS[limit] })
  );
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
