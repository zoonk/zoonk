import "server-only";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getAllowance } from "../../entitlements/get-allowance";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { getLearnerSession } from "../../users/get-session";
import { siteTag } from "../sites/get-site";
import { findPauseEnd } from "./_utils/pause-end";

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

  const backAt = await findPauseEnd({ now: await getRequestInstant(), organizationId, userId });
  const allowance = backAt && (await getAllowance());
  const lessons = allowance?.items.find((item) => item.kind === "lessonStart");

  if (!backAt || !lessons) {
    return null;
  }

  return {
    backAt,
    lessonsLeft:
      lessons.rollingLimit === null
        ? null
        : Math.max(0, lessons.rollingLimit - lessons.usedLast30Days),
  };
}
