import "server-only";
import { findWorkSponsor } from "../../../entitlements/_utils/find-sponsor";
import { findBrandSubscription } from "../../sites/subscription";
import { isCompanyFull } from "../full-bills";

/**
 * When a company pays for someone's lessons again, or null unless its month's limit is all that
 * stopped it. A company that never paid for them, or whose plan ends with the month, promises no
 * return.
 */
export async function findPauseEnd({
  goalId,
  now,
  organizationId,
  userId,
}: {
  /** One plan, since a company can pay for some and not for a job's. */
  goalId?: string;
  now: Date;
  organizationId: string;
  userId: string;
}): Promise<Date | null> {
  if (!(await isCompanyFull(organizationId))) {
    return null;
  }

  const [payer, subscription] = await Promise.all([
    findWorkSponsor({ now, organizationId, subject: goalId ? { goalId } : undefined, userId }),
    findBrandSubscription({ now, organizationId }),
  ]);

  const isEnding = subscription?.cancelAtPeriodEnd || subscription?.cancelAt;
  return payer && subscription?.periodEnd && !isEnding ? subscription.periodEnd : null;
}
