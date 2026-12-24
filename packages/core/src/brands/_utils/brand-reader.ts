import "server-only";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../../cache/tags";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandActor, type BrandRefusal, getBrandActor } from "./brand-actor";

export type BrandReader = BrandActor & {
  status: "ready";
  /** Only a subscribed company reads who its learners are; the others read counts. */
  subscribed: boolean;
};

/**
 * A member of the company reading its dashboard. Every read of a page asks, so a request answers
 * once, and each one carries the tag the team's writes expire.
 */
export async function getBrandReader(organizationId?: string): Promise<BrandReader | BrandRefusal> {
  "use cache: private";

  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));
  const subscription = await findBrandSubscription({ organizationId: actor.organizationId });
  return { ...actor, subscribed: subscription !== null };
}
