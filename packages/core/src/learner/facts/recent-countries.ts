import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag } from "../../cache/tags";
import { type RecentCountries, loadRecentCountries } from "../../goals/_utils/country-suggestions";
import { getLearnerScope } from "../_utils/learner-scope";

/** On a company's site, only the countries of the goals with it. GET-only fact behind the capability's authorization; write responses read it fresh. */
export async function readRecentCountries(userId: string): Promise<RecentCountries> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId));

  const learner = await getLearnerScope();
  const organizationId = learner?.userId === userId ? learner.organizationId : undefined;

  return loadRecentCountries(userId, organizationId);
}
