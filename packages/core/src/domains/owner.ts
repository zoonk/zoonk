import "server-only";
import { type SiteDomain, type TransactionClient, db } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../auth/subscription";
import { findBrandSubscription } from "../brands/sites/subscription";
import { revalidateCourseContent } from "../cache/revalidate-course-content";
import { siteHostTag, siteTag } from "../cache/tags";
import { expirePage, owePageNoticeIfPublic } from "../people/publish/page-notice";

/** Whose address it is: a company's opens its site, a person's their page. */
export type DomainOwner = { organizationId: string } | { userId: string };

/** The app that answers at an address, each its own Vercel project. */
export type DomainApp = "people" | "sites";

type Owned = Pick<SiteDomain, "organizationId" | "userId">;

/** A closed account's row has no owner left, and only people's accounts leave theirs behind. */
export function getDomainApp({ organizationId }: Owned): DomainApp {
  return organizationId ? "sites" : "people";
}

/**
 * Call it in the transaction of every write that starts or stops an address opening. A person's page
 * names its one address everywhere, so the other apps are told until they answer. None for a closed
 * account, whose page is gone already.
 */
export async function oweDomainNotice(
  tx: TransactionClient,
  { userId }: Pick<Owned, "userId">,
): Promise<void> {
  if (userId) {
    await owePageNoticeIfPublic(tx, { userId });
  }
}

/** The same for this app, once it's committed. */
export async function expireDomain({
  hostname,
  organizationId,
  userId,
}: Owned & { hostname: string }): Promise<void> {
  if (organizationId) {
    revalidateCourseContent([siteTag(organizationId), siteHostTag(hostname)]);
  }

  if (userId) {
    await expirePage({ userId });
  }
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
