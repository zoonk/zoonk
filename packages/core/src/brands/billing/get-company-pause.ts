import "server-only";
import { cacheTag } from "next/cache";
import { getAllowanceCacheTag, siteTag } from "../../cache/tags";
import { ALLOWANCE_SHOWS_FROM } from "../../entitlements/contract";
import { getAllowance } from "../../entitlements/get-allowance";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { getLearnerSession } from "../../users/get-session";
import { findPauseEnd } from "./_utils/pause-end";

export type CompanyPause = {
  /** When the company's next month starts, and its limit with it. */
  backAt: Date;
  /** What the person's own plan still has this month, once only a few are left; null until then. */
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

  const { remaining } = lessons;
  const isShown = remaining !== null && remaining <= ALLOWANCE_SHOWS_FROM;

  return { backAt, lessonsLeft: isShown ? remaining : null };
}
