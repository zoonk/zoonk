import "server-only";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { headers } from "next/headers";
import { PATH_HEADER } from "./path-header";
import { getCompanySite } from "./site";

const HOME = /^\/(?:[a-z]{2}\/?)?(?:\?|$)/u;

/**
 * Someone with a plan here who opens the site's address came to go on with it. From one of its
 * pages, they asked for the courses. A team looking over its academy before it goes live came for that.
 */
export async function openPlan(): Promise<void> {
  const request = await headers();
  const isOpening = request.get("sec-fetch-dest") === "document";

  if (!isOpening || !HOME.test(request.get(PATH_HEADER) ?? "/")) {
    return;
  }

  if (!isPrivateSite(await getCompanySite()) && (await getActiveGoalId())) {
    redirect({ href: "/learn", locale: await getAppLocale() });
  }
}
