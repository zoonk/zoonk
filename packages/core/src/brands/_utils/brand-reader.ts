import "server-only";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandActor, type BrandRefusal, getBrandActor } from "./brand-actor";

export type BrandReader = BrandActor & {
  status: "ready";
  /** Only a subscribed company reads who its learners are; the others read counts. */
  subscribed: boolean;
};

/** A member of the company reading its dashboard. */
export async function getBrandReader(organizationId?: string): Promise<BrandReader | BrandRefusal> {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const subscription = await findBrandSubscription({ organizationId: actor.organizationId });
  return { ...actor, subscribed: subscription !== null };
}
