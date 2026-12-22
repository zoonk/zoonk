import "server-only";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag } from "../../cache/tags";
import { findWorkSponsor } from "../../entitlements/_utils/find-sponsor";
import { getAllowance } from "../../entitlements/get-allowance";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSponsor } from "../../learner/facts/sponsor";
import { getLearnerSession } from "../../users/get-session";
import { siteTag } from "../sites/get-site";
import { findBrandSubscription } from "../sites/subscription";

export type CompanyPause = {
  /** When the company's next month starts, and its limit with it. */
  backAt: Date;
  /** What the person's own plan still has this month, or null when it has no such limit. */
  lessonsLeft: number | null;
};

/**
 * On a company's site, for someone whose lessons it pays: the company reached its month's limit, so
 * their next ones are on their own plan until its month starts again. Null at any other time, and
 * when the company's plan ends with the month.
 */
export async function getCompanyPause(): Promise<CompanyPause | null> {
  "use cache: private";

  const session = await getLearnerSession();
  const organizationId = session?.site?.organizationId;

  if (!session || !organizationId || session.user.isAnonymous) {
    return null;
  }

  const userId = session.user.id;
  cacheTag(getAllowanceCacheTag(userId), siteTag(organizationId));

  const now = await getRequestInstant();

  const [open, payer] = await Promise.all([
    readSponsor({ organizationId, userId }),
    findWorkSponsor({ now, organizationId, userId }),
  ]);

  if (open || !payer) {
    return null;
  }

  const [subscription, allowance] = await Promise.all([
    findBrandSubscription({ now, organizationId }),
    getAllowance(),
  ]);

  const lessons = allowance?.items.find((item) => item.kind === "lessonStart");

  if (
    !subscription?.periodEnd ||
    subscription.cancelAtPeriodEnd ||
    subscription.cancelAt ||
    !lessons
  ) {
    return null;
  }

  return {
    backAt: subscription.periodEnd,
    lessonsLeft:
      lessons.rollingLimit === null
        ? null
        : Math.max(0, lessons.rollingLimit - lessons.usedLast30Days),
  };
}
