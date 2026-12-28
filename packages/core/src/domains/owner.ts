import "server-only";
import { type SiteDomain, type TransactionClient, db } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../auth/subscription";
import { findBrandSubscription } from "../brands/sites/subscription";
import { getPersonCacheTag, siteHostTag, siteTag } from "../cache/tags";

/** Whose address it is: a company's opens its site, a person's their page. */
export type DomainOwner = { organizationId: string } | { userId: string };

/** The app that answers at an address, each its own Vercel project. */
export type DomainApp = "people" | "sites";

type Owned = Pick<SiteDomain, "organizationId" | "userId">;

/** A closed account's row has no owner left, and only people's accounts leave theirs behind. */
export function getDomainApp({ organizationId }: Owned): DomainApp {
  return organizationId ? "sites" : "people";
}

/** What was read through this address, and as its owner's canonical one. */
export function getDomainTags({ hostname, organizationId, userId }: Owned & { hostname: string }) {
  return [
    siteHostTag(hostname),
    ...(organizationId ? [siteTag(organizationId)] : []),
    ...(userId ? [getPersonCacheTag(userId)] : []),
  ];
}

/** An own domain is part of a subscription, a company's or a person's. */
export async function isDomainPaid(
  { organizationId, userId }: Owned,
  client: TransactionClient = db,
): Promise<boolean> {
  if (organizationId) {
    return Boolean(await findBrandSubscription({ db: client, organizationId }));
  }

  return Boolean(
    userId && (await findActiveSubscriptionForUser({ client, now: new Date(), userId })),
  );
}
